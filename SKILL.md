---
name: ima-content-pipeline
description: IMA知识库内容上传完整流水线。涵盖从原始文案到识别卡生成再到上传的全流程。当用户需要：(1)将文案/文章上传到IMA知识库，(2)为内容生成领域识别码和结构化识别卡，(3)进行16大领域分类判定，(4)按格式D标准生成完整识别卡文档，(5)通过API上传Markdown内容到IMA时使用此技能。触发词包括：上传到IMA、IMA上传、生成识别卡、识别码、文案上传、内容入库。
---

# IMA Content Pipeline

IMA 内容生产流水线：原始文案 → 领域分类 → 识别卡生成 → 格式校验 → API上传。

## 核心流程

```
原始文案 → [Step 1: 分类] → [Step 2: 生成识别卡] → [Step 3: 格式自检] → [Step 4: 上传] → media_id
```

## Step 1: 领域分类

按照16大领域分类体系对文案进行分类。详见 [references/domain-classification.md](references/domain-classification.md)。

**分类优先级：核心叙事 > 情感驱动 > 表面关键词**

关键约束：
- 不被表面关键词误导（如"国际足联"不一定是体育类）
- 必须深入到二级品类（如"爱国主义"→"外交博弈"）
- 主领域 + 辅助领域 + 二级品类，三件套缺一不可

## Step 2: 生成识别卡

使用识别模板卡v3.0生成完整结构化识别卡。详见 [references/identification-template.md](references/identification-template.md)。

**格式D标准 —— 识别卡才是最终产品，文案正文只是原材料。**

### 识别码规则
```
格式: 【{主领域}-{二级品类}-{核心主题10字内概括}】
变量本身不含【】，模板中由代码包裹
```

### 必填字段清单
详见 [references/field-checklist.md](references/field-checklist.md)。

**关键认知：**
- 识别标题 = 识别码内容（带双引号），≠ 文章标题
- project_title ≠ 识别标题，是文章的实际标题
- 所有字符串值必须用双引号 `"..."` 包裹
- YAML frontmatter 两端必须各有 `---` 分隔符

## Step 3: 格式自检

上传前逐条对照错误记忆库检查。详见 [references/error-memory.md](references/error-memory.md)。

**必须逐项检查：**
1. YAML frontmatter 两端 `---` 完整？
2. 识别标题 = 识别码格式（非文章标题）？
3. 二级品类字段非空？
4. 所有字符串值双引号包裹？
5. 识别码无重复括号 `【【...】】`？
6. 全部必填字段齐全？（至少24个）

**发现任何错误 → 修正后从Step 1重新走，不上传。**

## Step 4: 上传到IMA

使用 Node.js 脚本执行4步API流程：

```
check_repeated_names → create_media → COS upload → add_knowledge
```

### 执行方式

```bash
node scripts/ima-upload.cjs --card <识别卡文件路径> --code <识别码>
```

或直接调用脚本中的 `uploadCard(cardContent, recognitionCode)` 函数。

### 凭据

从 `C:\Users\jin\.config\ima\credentials.json` 读取 `client_id` 和 `api_key`。
不要使用代理缓存（get-token.ps1可能返回过期key）。

### 环境配置

| 项目 | 值 |
|------|-----|
| KB_ID | `N4DGToL3LQjJqSB7OIshSXGWinvbolCRokgex8rEs4o=` |
| FOLDER_ID | `folder_7447913584136538` |
| MEDIA_TYPE | 7 (Markdown) |
| API_HOST | `ima.qq.com` |
| 凭据路径 | `C:\Users\jin\.config\ima\credentials.json` |

## 错误处理快速参考

| 症状 | 根因 | 修复 |
|------|------|------|
| COS 403 | cos_key 字段路径错误，应为 `data.cos_credential.cos_key` | 检查 create_media 返回结构 |
| COS 403 | cos_key 为 undefined | 同上，不是权限问题 |
| 中文乱码 | PowerShell 5.1 UTF-8→GBK静默转换 | 使用 Node.js 方案 |
| 401 Unauthorized | 代理返回过期 api_key | 直接从 credentials.json 读取 |
| 上传后识別码重复括号 | 变量已含【】+模板又包一层 | 变量裸码，模板包装 |

全部错误清单见 [references/error-memory.md](references/error-memory.md)。

## 最佳实践

1. **先分类再填卡**：不要跳过领域判定直接写识别卡
2. **识别卡是最终产品**：绝不上传原始文案，必须经过结构化
3. **上传前必自检**：对照错误记忆库逐项检查，不做"凭感觉"上传
4. **从scripts目录执行**：确保 `./cos-upload.cjs` 等相对路径正确解析
5. **凭据直接从文件读**：不经过代理缓存
