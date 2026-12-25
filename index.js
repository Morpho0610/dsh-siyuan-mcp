/**
 * SiYuan guard — one plugin row owns the SiYuan MCP connection, delete
 * protection, token settings, and the built-in usage guide.
 *
 * - Mounts the SiYuan MCP server through `ctx.mcpManager`, validating the
 *   endpoint and HTTP allowlist first.
 * - Keeps the SiYuan API token in the DSH credentials store only. The token
 *   setting in an old profile is migrated and removed from the profile.
 * - Delete protection has two modes: ask-and-confirm once, or forbid outright.
 * - Reads are capped before entering the model context.
 */
import z from '@deepseek-ai/schemastery'
import { BRIEF, GUIDE } from './guide.js'
import { buildEndpoint, DEFAULT_HTTP_ALLOWLIST } from './lib/endpoint.js'
import { DeleteGuard, messageText } from './lib/guard.js'
import { registerSettingsRoute } from './lib/settings-route.js'
import { testSiYuanConnection } from './lib/status.js'
import { TOKEN_REF, normalizeToken, resolveToken } from './lib/token.js'
import { truncateContent } from './lib/truncate.js'

/** MCP server namespace this row mounts. */
const SERVER_NAME = 'siyuan'

/**
 * Credentials template for the mounted MCP server. The manager resolves it
 * on each connection and replaces the connection when the token changes.
 */
const AUTHORIZATION = 'Token ${credential:' + TOKEN_REF + '}'

export const inject = ['tools', 'mcpManager', 'credentials', 'systemPrompt']

export const Config = z.object({
  scheme: z.union([z.const('http'), z.const('https')]).default('http').volatile()
    .description('思源服务协议：http 或 https；HTTP 仅允许回环地址或下方白名单'),
  host: z.string().default('172.20.58.35').volatile()
    .description('思源服务器 IP 或主机名'),
  port: z.number().step(1).min(1).max(65535).default(6806).volatile()
    .description('思源服务端口'),
  httpAllowlist: z.string().default(DEFAULT_HTTP_ALLOWLIST).volatile()
    .description('HTTP 白名单：逗号或换行分隔的 IP、CIDR 网段或主机名；回环地址始终允许'),
  apiKey: z.string().role('secret').default('').volatile()
    .description('已废弃：仅用于迁移旧配置。Token 保存后写入 DSH 凭据库并从配置中删除'),
  forbidDelete: z.boolean().default(false).volatile()
    .description('打开后完全禁止删除；关闭时删除前需要你在对话里二次确认'),
  agentsMd: z.string().default('').volatile()
    .description('本插件的使用约定（AGENTS.md）：填写后作为系统提示注入，约束模型使用思源工具的行为；与内置思源指南冲突时，一律以本约定为准'),
  guideEnabled: z.boolean().default(true).volatile()
    .description('内置思源笔记指南开关：开启后按下方的版本选择注入系统提示；关闭等同不注入'),
  guideLevel: z.union([z.const('off'), z.const('brief'), z.const('full')]).default('brief').volatile()
    .description('内置思源笔记指南版本：brief 精简版（只保留结构与排版规则），full 完整版（含工具用法）；off 仅为兼容旧配置保留，实际请用上面的开关'),
})

/** Read a schemastery volatile accessor or a plain config value. */
function fieldValue(field, fallback) {
  if (field === undefined || field === null) return fallback
  if (typeof field.get === 'function') return field.get()
  return field
}

function readSettings(config) {
  return {
    scheme: fieldValue(config.scheme, 'http'),
    host: fieldValue(config.host, '127.0.0.1'),
    port: fieldValue(config.port, 6806),
    httpAllowlist: fieldValue(config.httpAllowlist, DEFAULT_HTTP_ALLOWLIST),
  }
}

function readBoolean(config, name) {
  return fieldValue(config[name], false) === true
}

function describeMcp(ctx) {
  const view = ctx.mcpManager.list().find(server => server.name === SERVER_NAME)
  if (view === undefined) return { ok: false, text: 'MCP：未注册思源服务器。' }
  const status = view.status
  if (status.state === 'connected') {
    if (status.toolCount === 0) {
      return { ok: false, text: 'MCP：已连接，但思源没有开放任何工具；请在思源设置中开放 MCP 工具。' }
    }
    return { ok: true, text: `MCP：已连接，发现 ${status.toolCount} 个工具。` }
  }
  if (status.state === 'connecting') return { ok: false, text: 'MCP：正在连接。' }
  if (status.state === 'reconnecting') {
    return { ok: false, text: `MCP：重连中（第 ${status.attempt}/${status.maxAttempts} 次）：${status.lastError ?? '未知错误'}` }
  }
  if (status.state === 'waiting-credentials') {
    return { ok: false, text: `MCP：等待凭据：${status.lastError ?? '未知原因'}` }
  }
  if (status.state === 'waiting-authorization') {
    return { ok: false, text: `MCP：等待授权（${status.reason}）：${status.lastError ?? '未知原因'}` }
  }
  if (status.state === 'failed') {
    const reason = status.reason ?? '未知原因'
    return { ok: false, text: `MCP：连接失败（${reason}）：${status.lastError ?? '未知错误'}` }
  }
  return { ok: false, text: `MCP：${status.state}` }
}

export function apply(ctx, config) {
  const guard = new DeleteGuard()

  /** Mount the MCP server for the configured endpoint, replacing the previous registration. */
  let disposeServer
  const mount = (retry) => {
    disposeServer?.()
    disposeServer = undefined
    try {
      const endpoint = buildEndpoint(readSettings(config))
      disposeServer = ctx.mcpManager.register(SERVER_NAME, {
        transport: 'streamable-http',
        url: endpoint.url,
        headers: { Authorization: AUTHORIZATION },
      })
    } catch (error) {
      if (error?.name === 'SettingsError') {
        console.error(`[siyuan-guard] 思源地址配置无效：${error.message}`)
        return
      }
      // The previous registration may still be unwinding; try once more shortly.
      if (retry === true) console.error('[siyuan-guard] 重新挂载思源 MCP 失败：', error)
      else setTimeout(() => mount(true), 300)
    }
  }
  mount()
  ctx.effect(() => () => { disposeServer?.(); disposeServer = undefined }, 'siyuan-guard: unmount the SiYuan MCP server')

  const legacyTokenValue = () => {
    const raw = fieldValue(config.apiKey, '')
    return typeof raw === 'string' ? raw.trim() : ''
  }

  /** Move an old plaintext apiKey into the credentials store and delete it from the row. */
  const migrateLegacyToken = async () => {
    const legacy = legacyTokenValue()
    if (legacy.length === 0) return
    let token
    try {
      token = normalizeToken(legacy)
      await ctx.credentials.set(TOKEN_REF, token)
    } catch (error) {
      console.error('[siyuan-guard] 迁移旧 API Token 失败：', error)
      return
    }
    const entry = ctx.fiber?.entry
    const editor = ctx.get('configEditor')
    if (entry === undefined || editor === undefined) {
      console.warn('[siyuan-guard] Token 已写入凭据库，但当前环境不能清理 profile 中的 apiKey')
      return
    }
    try {
      await editor.edit(entry, current => {
        const next = { ...current }
        delete next.apiKey
        return next
      })
    } catch (error) {
      // During a hot reload the config editor may be inside its own HMR
      // transaction; opening the settings page retries this cleanup.
      if (String(error?.message ?? '').includes('HMR transactions cannot be nested')) return
      console.error('[siyuan-guard] Token 已写入凭据库，但删除配置中的 apiKey 失败：', error)
    }
  }
  // Start outside the HMR transaction that may have loaded this plugin.
  const migrationTimer = setTimeout(() => { void migrateLegacyToken() }, 100)
  ctx.effect(() => () => clearTimeout(migrationTimer), 'siyuan-guard: token migration timer')

  /**
   * Effective guide level: 'off' | 'brief' | 'full'.
   * The switch decides whether the guide is injected at all; the level only picks
   * which text. A legacy 'off' value keeps meaning "not injected".
   */
  const readGuideLevel = () => {
    if (fieldValue(config.guideEnabled, true) === false) return 'off'
    const raw = fieldValue(config.guideLevel, 'brief')
    const level = typeof raw === 'string' ? raw : 'brief'
    if (level === 'off') return 'off'
    return level === 'full' ? 'full' : 'brief'
  }

  /** The plugin AGENTS.md text configured by the user, '' when unset. */
  const readAgentsMd = () => {
    const raw = fieldValue(config.agentsMd, '')
    return typeof raw === 'string' ? raw.trim() : ''
  }

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'siyuan:guide',
    order: 8900,
    interpolate: false,
    text: () => {
      const level = readGuideLevel()
      if (level === 'off') return ''
      return level === 'full' ? GUIDE : BRIEF
    },
  }), 'siyuan-guard: built-in usage guide')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'siyuan:agents-md',
    order: 9000,
    interpolate: false,
    text: () => {
      const body = readAgentsMd()
      if (body.length === 0) return ''
      const priority = readGuideLevel() === 'off'
        ? ''
        : '> ⚠️ 本节的优先级高于上文的内置思源指南；两者冲突时，一律以本节为准。\n\n'
      return `## 思源笔记（SiYuan MCP）使用约定\n\n${priority}${body}`
    },
  }), 'siyuan-guard: agents.md prompt section')

  ctx.on('loader/volatile-update', (paths) => {
    if (!Array.isArray(paths)) return
    const changed = new Set(paths.map(path => path.join('.')))
    if (changed.has('host') || changed.has('port') || changed.has('scheme') || changed.has('httpAllowlist')) {
      setTimeout(() => mount(false), 150)
    }
  })

  ctx.on('session/event', (session, event) => {
    if (event?.type !== 'user/message') return
    const text = messageText(event.data?.content).trim()
    if (text.length === 0) return
    guard.onUserMessage(session?.id, text)
  })

  ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = guard.preExecute(exec, readBoolean(config, 'forbidDelete'))
    if (decision !== undefined) return decision
    return next()
  })

  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    if (typeof exec?.name !== 'string' || !exec.name.startsWith('mcp__siyuan__')) return decision
    if (result?.isError === true || decision.kind !== 'accept') return decision
    if (decision.content !== undefined || decision.value !== undefined) return decision
    const content = truncateContent(result.content)
    if (content === result.content) return decision
    return { kind: 'accept', content }
  })

  ctx.inject(['connection'], (scope) => {
    scope.effect(() => {
      const registration = Promise.resolve(registerSettingsRoute(scope.connection, {
        async read() {
          // This request runs outside an HMR transaction, so the config editor
          // can persist the cleanup even when the plugin was hot-reloaded.
          if (legacyTokenValue().length > 0) await migrateLegacyToken()
          const info = await ctx.credentials.describe(TOKEN_REF)
          return { tokenConfigured: info.configured === true, tokenWritable: info.writable !== false }
        },
        async validate(settings) {
          buildEndpoint(settings)
        },
        async test(settings, tokenDraft, signal) {
          const token = typeof tokenDraft === 'string' && tokenDraft.trim().length > 0
            ? normalizeToken(tokenDraft)
            : normalizeToken(await resolveToken(ctx.credentials))
          return testSiYuanConnection(settings, token, { signal })
        },
        async saveToken(token) {
          const value = normalizeToken(token)
          await ctx.credentials.set(TOKEN_REF, value)
          return { tokenConfigured: true }
        },
      }))
      return async () => (await registration)()
    })
  })

  ctx.inject(['commands'], (scope) => {
    scope.commands.register({
      name: 'siyuan-status',
      description: '测试思源连接并报告版本、笔记本数量与 MCP 工具状态',
      recordInput: false,
      async handler({ signal }) {
        try {
          const token = normalizeToken(await resolveToken(ctx.credentials))
          const result = await testSiYuanConnection(readSettings(config), token, { signal })
          const mcp = describeMcp(ctx)
          const text = [
            `思源 ${result.version || '（版本未知）'} @ ${result.endpoint}`,
            `Token 有效，共 ${result.notebooks} 个笔记本。`,
            mcp.text,
          ].join('\n')
          return { kind: mcp.ok ? 'success' : 'error', text }
        } catch (error) {
          return {
            kind: 'error',
            text: signal?.aborted ? '连接检查已取消。' : error.message,
          }
        }
      },
    })
  })
}
