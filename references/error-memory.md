# 错误记忆库 — IMA 上传完整错误清单

> 来源：2026-04-09 至 2026-05-09 全部会话交互回溯
> 编号：E1–E15

---

## 🔧 环境与工具（E1–E4, E13）

### E1: gh.exe 路径假设
- **错误**: 假设 gh CLI 在 `C:\Program Files\GitHub CLI\`
- **正确**: 实际路径 `C:\Users\jin\AppData\Local\Programs\GitHub CLI\bin\gh.exe`
- **教训**: 安装后必须 `where` 验证实际路径，不依赖文档或假设

### E2: GitHub token 截断
- **错误**: 手动复制 token → 36字符（应为40字符）
- **教训**: 必须用 GitHub 页面的「点击复制」按钮，不能手动选择复制

### E3: PowerShell 5.1 UTF-8 → GBK 静默转换
- **现象**: 中文标题和内容上传后乱码，API 不报错
- **根因**: PowerShell 5.1 的 `Invoke-RestMethod` 将请求 Body 静默转 GBK
- **教训**: Windows 中文环境下 IMA API 调用首选 Node.js 方案，不用 PowerShell

### E4: 代理返回过期 api_key
- **现象**: get-token.ps1 通过代理获取凭证，返回旧 api_key
- **修复**: 直接从 `C:\Users\jin\.config\ima\credentials.json` 读取
- **教训**: credentials.json 比代理缓存可靠，API 调用直接读文件

### E13: workspace 路径混淆
- **错误**: 混淆 `.qclaw` 和 `.openclaw` 两个目录
- **正确**: workspace = `C:\Users\jin\.openclaw\workspace`
- **教训**: 以 runtime meta 中的 `repo` 字段为准

---

## 🏷️ 分类与识别（E5, E10–E11）

### E5: 表面关键词误导分类
- **错误**: FIFA 文章看到"国际足联"→归体育类
- **正确**: 核心叙事是"央视拒绝+国家立场"→时政军事
- **教训**: **核心叙事 > 情感驱动 > 表面关键词**

### E10: 识别标题填成文章标题
- **错误**: `识别标题: 央视拒绝天价转播费：2.1亿不如造3架歼20`
- **正确**: `识别标题: "时政军事-外交博弈-央视拒绝国际足联天价世界杯版权费"`
- **教训**: **识别标题 = 识别码内容**（双引号包裹），≠ 文章标题

### E11: 二级品类字段留空
- **错误**: `领域归属_二级品类: ""`（空）
- **教训**: 主领域 + 辅助领域 + 二级品类，三件套缺一不可

---

## 📤 上传格式（E7–E9, E12, E14）

### E7: 上传原文而非完整识别卡
- **错误**: 把文案原文当作最终交付物上传
- **正确**: 识别卡才是最终产品，文案正文只是原材料
- **教训**: 必须经过完整的结构化识别卡生成流程

### E8: 无 pre-upload 格式自检
- **错误**: 生成识别卡后直接上传，不检查
- **教训**: 必须 dry-run 逐字段对照必填清单检查

### E9: 识别码双括号【【...】】
- **现象**: 上传后显示 `【【时政军事-爱国主义-...】】`
- **根因**: 变量已含【】+ 模板又包一层
- **教训**: RECOGNITION_CODE 变量裸码，模板中写 `识别码: ${RECOGNITION_CODE}`

### E12: 遗漏8个必填字段
- **遗漏字段**: viral_mechanism, similar_reference, interaction_hook_1/2, fact_check_needed, sensitive_check, disclaimer_needed
- **教训**: 维护必填字段清单，上传前逐项对照

### E14: YAML frontmatter 缺开头 `---`
- **错误**: 文件只有结尾 `---`，缺少开头 `---`
- **后果**: validateFrontmatter() 检测不到有效 frontmatter → 直接退出
- **教训**: YAML frontmatter 两端 `---` 缺一不可

---

## 🔌 API与技术（E6, E15）

### E6: cos_key 路径错误 → COS 403
- **错误**: 取 `data.cos_key` → undefined
- **正确路径**: `data.cos_credential.cos_key`
- **教训**: COS 403 先检查 cos_key 是否为 undefined，不是权限问题

### E15: cos-upload.cjs 路径不在搜索列表
- **现象**: 从非 scripts 目录执行时找不到 `./cos-upload.cjs`
- **修复**: 从 scripts 目录执行，或确保脚本搜索路径包含 ima-upload 目录
- **教训**: 上传前验证脚本可解析

---

## 固化行为指令

执行任何 IMA 上传任务时，必须：

1. **主动调取本错误记忆库逐条对照**
2. **分类判断**：先识别核心叙事和情感终点，不碰表面关键词
3. **识别卡是最终产品**：绝不上传原始文案
4. **上传前必自检**：对照必填字段清单逐项检查
5. **YAML frontmatter**：检查两端 `---` 分隔符
6. **凭据**：直接从 credentials.json 读取
7. **使用 Node.js**：不用 PowerShell 发 API 请求
8. **本库为活文档**：发现新错误自动追加并编号
