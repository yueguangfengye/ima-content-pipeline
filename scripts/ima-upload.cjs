#!/usr/bin/env node
'use strict';

// ============================================================
// IMA Content Pipeline — 通用上传脚本
// 用法:
//   node ima-upload.cjs --card <识别卡文件路径> --code <识别码>
//   或作为模块: const { uploadCard } = require('./ima-upload.cjs');
// ============================================================

const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// === 环境配置 ===
const CONFIG = {
  credsPath: 'C:\\Users\\jin\\.config\\ima\\credentials.json',
  kbId: 'N4DGToL3LQjJqSB7OIshSXGWinvbolCRokgex8rEs4o=',
  folderId: 'folder_7447913584136538',
  mediaType: 7,
  apiHost: 'ima.qq.com',
};

// === 工具函数 ===

function loadCreds() {
  const raw = fs.readFileSync(CONFIG.credsPath, 'utf8');
  return JSON.parse(raw);
}

function imaPost(pathname, body) {
  return new Promise((resolve, reject) => {
    const creds = loadCreds();
    const bodyStr = JSON.stringify(body);
    const buf = Buffer.from(bodyStr, 'utf8');
    const options = {
      hostname: CONFIG.apiHost,
      port: 443,
      path: '/' + pathname,
      method: 'POST',
      headers: {
        'ima-openapi-clientid': creds.client_id,
        'ima-openapi-apikey': creds.api_key,
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': buf.length,
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve(data); }
      });
    });
    req.on('error', reject);
    req.write(buf);
    req.end();
  });
}

function hmacSha1(key, data) {
  return crypto.createHmac('sha1', key).update(data).digest('hex');
}

function sha1(data) {
  return crypto.createHash('sha1').update(data).digest('hex');
}

function cosUpload({ filePath, secretId, secretKey, token, bucket, region, cosKey, contentType, startTime, expiredTime }) {
  return new Promise((resolve, reject) => {
    const fileContent = fs.readFileSync(filePath);
    const hostname = `${bucket}.cos.${region}.myqcloud.com`;
    const pathname = `/${cosKey}`;
    const signHeaders = {
      'content-length': String(fileContent.length),
      host: hostname,
    };
    const keyTime = `${startTime};${expiredTime}`;
    const signKey = hmacSha1(secretKey, keyTime);
    const httpString = `put\n${pathname}\n\n${Object.keys(signHeaders).map(k => `${k}=${signHeaders[k]}`).join('&')}\n`;
    const signature = hmacSha1(signKey, `sha1\n${keyTime}\n${sha1(httpString)}\n`);
    const authorization = [
      `q-sign-algorithm=sha1`, `q-ak=${secretId}`, `q-sign-time=${keyTime}`, `q-key-time=${keyTime}`,
      `q-header-list=${Object.keys(signHeaders).map(k => k.toLowerCase()).join(';')}`,
      `q-url-param-list=`, `q-signature=${signature}`
    ].join('&');

    const options = {
      hostname, port: 443, path: pathname, method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Content-Length': fileContent.length,
        Authorization: authorization,
        'x-cos-security-token': token,
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve();
        else reject(new Error(`COS ${res.statusCode}: ${data}`));
      });
    });
    req.on('error', reject);
    req.write(fileContent);
    req.end();
  });
}

// === 核心上传函数 ===

/**
 * 上传识别卡到IMA知识库（4步流程）
 * @param {string} cardContent - 识别卡内容
 * @param {string} recognitionCode - 识别码（不含【】括号）
 * @returns {Promise<{mediaId: string, fileName: string}>}
 */
async function uploadCard(cardContent, recognitionCode) {
  const fileName = `【${recognitionCode}】.md`;
  const tmpFile = path.join(process.env.TEMP || 'C:\\Users\\jin\\AppData\\Local\\Temp', `ima_upload_${Date.now()}.md`);
  fs.writeFileSync(tmpFile, cardContent, 'utf8');
  console.log(`File: ${fileName}, Size: ${fs.statSync(tmpFile).size} bytes`);

  // Step 1: check_repeated_names
  console.log('\n=== Step 1: check_repeated_names ===');
  const check = await imaPost('openapi/wiki/v1/check_repeated_names', {
    params: [{ name: fileName, media_type: CONFIG.mediaType }],
    knowledge_base_id: CONFIG.kbId,
    folder_id: CONFIG.folderId,
  });
  console.log('code:', check.code, 'msg:', check.msg);
  if (check.code !== 0) throw new Error('check_repeated_names failed: ' + JSON.stringify(check));

  // Step 2: create_media
  console.log('\n=== Step 2: create_media ===');
  const fileSize = fs.statSync(tmpFile).size;
  const create = await imaPost('openapi/wiki/v1/create_media', {
    file_name: fileName,
    file_size: fileSize,
    content_type: 'text/markdown',
    knowledge_base_id: CONFIG.kbId,
    file_ext: 'md',
    folder_id: CONFIG.folderId,
  });
  console.log('code:', create.code, 'msg:', create.msg);
  if (create.code !== 0) throw new Error('create_media failed: ' + JSON.stringify(create));

  const mediaId = create.data.media_id;
  // ⚠️ 正确路径: data.cos_credential.cos_key（非 data.cos_key）
  const cosCred = create.data.cos_credential;
  const cosKey = cosCred && cosCred.cos_key;
  console.log('media_id:', mediaId, '| cos_key:', cosKey);

  if (!cosKey) throw new Error('cos_key is undefined — check create_media response structure');

  // Step 3: COS upload
  console.log('\n=== Step 3: COS upload ===');
  await cosUpload({
    filePath: tmpFile,
    secretId: cosCred.secret_id,
    secretKey: cosCred.secret_key,
    token: cosCred.token,
    bucket: cosCred.bucket_name,
    region: cosCred.region,
    cosKey: cosKey,
    contentType: 'text/markdown',
    startTime: cosCred.start_time,
    expiredTime: cosCred.expired_time,
  });
  console.log('COS upload successful');

  // Step 4: add_knowledge
  console.log('\n=== Step 4: add_knowledge ===');
  const add = await imaPost('openapi/wiki/v1/add_knowledge', {
    media_type: CONFIG.mediaType,
    media_id: mediaId,
    title: fileName,
    knowledge_base_id: CONFIG.kbId,
    folder_id: CONFIG.folderId,
    file_info: {
      cos_key: cosKey,
      file_size: fileSize,
      file_name: fileName,
    },
  });
  console.log('code:', add.code, 'msg:', add.msg);
  if (add.code !== 0) throw new Error('add_knowledge failed: ' + JSON.stringify(add));

  // Cleanup
  fs.unlinkSync(tmpFile);

  console.log('\n✅ Upload complete!');
  console.log('识别码:', recognitionCode);
  console.log('media_id:', mediaId);

  return { mediaId, fileName };
}

// === CLI 入口 ===

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--card' && args[i + 1]) opts.cardPath = args[++i];
    else if (args[i] === '--code' && args[i + 1]) opts.code = args[++i];
    else if (args[i] === '--content' && args[i + 1]) opts.content = args[++i];
  }
  return opts;
}

if (require.main === module) {
  const opts = parseArgs();
  if (!opts.code) {
    console.error('Usage: node ima-upload.cjs --card <path> --code <识别码>');
    console.error('   or: node ima-upload.cjs --content <card_content> --code <识别码>');
    process.exit(1);
  }

  let cardContent;
  if (opts.cardPath) {
    cardContent = fs.readFileSync(opts.cardPath, 'utf8');
  } else if (opts.content) {
    cardContent = opts.content;
  } else {
    console.error('Either --card or --content required');
    process.exit(1);
  }

  uploadCard(cardContent, opts.code).catch(e => {
    console.error('Upload failed:', e.message);
    process.exit(1);
  });
}

module.exports = { uploadCard, imaPost, CONFIG };
