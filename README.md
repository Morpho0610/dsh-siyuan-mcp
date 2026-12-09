# dsh-siyuan-mcp

思源笔记（SiYuan）的 DSH 插件：通过 MCP 连接思源内核，在插件配置页管理服务器地址、API Token 与删除保护，并内置一份面向模型的思源使用指南。

## 功能

- **MCP 连接**：按配置的 IP / 端口挂载思源 MCP 端点，工具名形如 `mcp__siyuan__*`。
- **Token 管理**：配置页粘贴思源 API Token，写入 DSH 凭据库（`SIYUAN_MCP_TOKEN`），MCP 连接从凭据库读取，换 Token 自动重连。
- **删除保护**（两档）：
  - 默认「二次确认」：删除类调用第一次被拦下，用户在对话里回复确认后，重试**同一工具 + 同一动作 + 完全相同参数**放行一次。
  - 开启「完全禁止删除」：所有删除类调用直接拒绝。
  - 覆盖 `document.delete`、`notebook.remove`、`block.delete`、`database.item_remove`、`asset.clean`、`repo.purge` 等 13 类操作。
- **使用约定（AGENTS.md）**：配置页可写一段本插件专用约定，作为系统提示注入。当它与内置指南同时注入时，**约定优先**——注入的约定段自带优先级声明，冲突处一律以你的 AGENTS.md 为准。
- **内置思源笔记指南**：`guide.js` 内置使用规范，标题右侧有总开关；开启后按下方选择的版本注入——精简版（约 250 tokens）/ 完整版（约 1.2k tokens）。关闭则两者都不注入。不依赖工作空间里是否有思源用户指南。

## 安装

1. 把本仓库放到插件目录，例如：

   ```bash
   git clone https://github.com/Morpho0610/dsh-siyuan-mcp.git /opt/dsh-plugins/dsh-siyuan-mcp
   ```

2. 安装运行时依赖（本插件不是 npm 发布包，clone 后需自行安装）：

   ```bash
   cd /opt/dsh-plugins/dsh-siyuan-mcp
   pnpm install --prod
   ```

3. 在 DSH 里安装并启用（任选其一）：
   - Web 界面：**插件 → 添加插件**，填绝对路径 `/opt/dsh-plugins/dsh-siyuan-mcp`
   - 命令行：`dsh plugin --profile web add /opt/dsh-plugins/dsh-siyuan-mcp`

4. 打开 **插件 → 思源笔记MCP**，填写服务器 IP / 端口与 API Token，保存。

## 依赖说明

运行时依赖在 `package.json` 的 `dependencies` 中声明：

| 包 | 用途 |
|---|---|
| `@deepseek-ai/schemastery` | 插件 Config 的 schema 校验 |
| `@deepseek-ai/cosmokit` | schemastery 的运行时依赖 |
| `@standard-schema/spec` | 类型定义 |

安装时执行 `pnpm install --prod`（或 `npm install --omit=dev`）即可，仓库不提交 `node_modules`。

## 配置项

| 字段 | 默认 | 说明 |
|---|---|---|
| `host` | `127.0.0.1` | 思源服务器 IP 或主机名 |
| `port` | `6806` | 思源服务端口 |
| `apiKey` | 空 | 思源 API Token（设置 → 关于 → API token） |
| `forbidDelete` | `false` | 开=完全禁止删除；关=删除前二次确认 |
| `agentsMd` | 空 | 本插件使用约定，作为系统提示注入，可影响笔记生成风格；与内置指南冲突时以它为准 |
| `guideEnabled` | `true` | 内置思源笔记指南总开关：关=不注入任何指南 |
| `guideLevel` | `brief` | 指南版本：`brief` 精简版 / `full` 完整版（`off` 仅为兼容旧配置保留） |

仓库中的 `cordis.patch.yml` 只放示例值（`127.0.0.1`、空 Token），安装后请在配置页填写真实值，不要把 Token 提交回仓库。

## 目录结构

```
.
├── index.js          # Host 半：MCP 挂载、凭据同步、删除守卫、提示注入
├── client.js         # 浏览器半：插件卡片页的配置表单
├── guide.js          # 内置思源使用指南（精简版 + 完整版）
├── cordis.patch.yml  # bundle 行定义（示例配置）
├── locale/           # 插件标题与描述（zh / en）
└── icon.png          # 插件图标
```
