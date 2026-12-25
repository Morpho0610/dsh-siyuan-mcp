# dsh-siyuan-mcp

思源笔记（SiYuan）的 DSH 插件：通过 MCP 连接思源内核，在插件配置页管理地址、Token、删除保护与使用约定，并内置一份面向模型的思源使用指南。

## 功能

- **MCP 连接**：按配置的地址挂载思源 MCP 端点，工具名形如 `mcp__siyuan__*`。
- **地址校验（支持 HTTPS）**：
  - `scheme` 可选 `http` / `https`，填 host 和 port。
  - HTTPS 允许任意有效主机。
  - HTTP 只允许回环地址（`localhost`、`127.x`、`::1`），或匹配「HTTP 白名单」的 IP / CIDR / 主机名。
  - 白名单默认为私有网段 `192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12`，可在配置栏中增删；留空时仅允许回环地址。
  - 非法主机名、端口、协议、白名单条目在保存或连接前就会被拒绝。
- **Token 仅存凭据库**：Token 写入 DSH 凭据库（`SIYUAN_MCP_TOKEN`），配置里不放 Token，页面也不回显。输入框留空保持原有 Token，填入新值则覆盖旧值。旧配置中的 `apiKey` 会在插件加载时自动迁移到凭据库并从 profile 配置中删除。
- **测试连接**：配置页「测试连接」按钮用当前表单里的地址和 Token（留空则用已保存的 Token）请求思源 `/api/system/version` 与 `/api/notebook/lsNotebooks`，返回思源版本和笔记本数量。
- **`/siyuan-status`**：在对话里检查思源版本、Token 有效性、笔记本数量，以及 MCP 连接的当前状态和工具数量。
- **读取截断**：`mcp__siyuan__*` 工具结果超过 40,000 个字符时只保留前 40,000 字符，并附带「内容已截断，请缩小范围后分段读取」的提示。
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

4. 打开 **插件 → 思源笔记MCP**，填写协议、主机、端口与白名单，填入 Token 并保存。
   - 同一台机器的思源默认地址是 `http://127.0.0.1:6806/mcp`。
   - 用局域网地址（如 `http://192.168.1.1:6806/mcp`）时，把 `192.168.1.1` 或对应网段写进白名单；或者改用 HTTPS。
   - Token 在思源的「设置 → 鉴权」中获取。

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
| `scheme` | `http` | 协议：`http` 或 `https` |
| `host` | `172.20.58.35` | 思源服务器 IP 或主机名 |
| `port` | `6806` | 思源服务端口（1–65535） |
| `httpAllowlist` | 私有网段 | HTTP 白名单，逗号/分号/换行分隔的 IP、CIDR 或主机名；回环地址始终允许 |
| `forbidDelete` | `false` | 开=完全禁止删除；关=删除前二次确认 |
| `agentsMd` | 空 | 本插件使用约定，作为系统提示注入，可影响笔记生成风格；与内置指南冲突时以它为准 |
| `guideEnabled` | `true` | 内置思源笔记指南总开关：关=不注入任何指南 |
| `guideLevel` | `brief` | 指南版本：`brief` 精简版 / `full` 完整版（`off` 仅为兼容旧配置保留） |
| `apiKey` | 空 | **已废弃**：只用于旧配置迁移。插件会把值写入凭据库并从配置中删除，新配置请不要再填 |

## 测试

```bash
npm test
```

测试覆盖地址与白名单校验、删除确认状态机、读取截断、REST 测试的错误分类和设置路由。全部使用 Node 内置 `node:test`，不依赖真实思源实例。

## 目录结构

```
.
├── index.js             # Host 半：MCP 挂载、凭据迁移、删除守卫、提示注入、截断
├── client.js            # 浏览器半：插件卡片页的配置表单
├── lib/
│   ├── endpoint.js      # 地址、端口与 HTTP 白名单校验
│   ├── guard.js         # 删除保护状态机
│   ├── status.js        # 思源 REST 连接测试
│   ├── token.js         # Token 校验与凭据库读取
│   ├── truncate.js      # 读取截断
│   └── settings-route.js # 配置页使用的认证 RPC 路由
├── guide.js             # 内置思源使用指南（精简版 + 完整版）
├── test/                # node:test 测试
├── cordis.patch.yml     # bundle 行定义（示例配置）
├── locale/              # 插件标题与描述（zh / en）
└── icon.png             # 插件图标
```

仓库中的 `cordis.patch.yml` 只放示例值（`127.0.0.1`、无 Token），安装后请在配置页填写真实值，不要把 Token 提交回仓库。
