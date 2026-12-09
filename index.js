/**
 * SiYuan guard — one plugin row owns the SiYuan MCP connection and delete protection.
 *
 * - Mounts the SiYuan server through `ctx.mcpManager` from the configured host
 *   and port, reading the API token from the credentials store.
 * - Delete protection has two modes. By default a destructive call is denied
 *   once and the user is asked to confirm in the conversation; a confirmed
 *   retry of the exact same call passes. With the switch on, deletion is
 *   forbidden outright.
 */
import z from '@deepseek-ai/schemastery'
import { BRIEF, GUIDE } from './guide.js'

/** Credentials-store key that holds the SiYuan API token. */
const CREDENTIAL_REF = 'SIYUAN_MCP_TOKEN'

/** MCP server namespace this row mounts. */
const SERVER_NAME = 'siyuan'

/** How long a confirmation request stays open. */
const CONFIRM_TTL_MS = 10 * 60 * 1000

/** How long a confirmed operation may be retried. */
const ALLOW_TTL_MS = 5 * 60 * 1000

/**
 * Destructive `action` values per SiYuan MCP tool. Anything not listed here
 * passes through; these are the calls that remove user content.
 */
const DESTRUCTIVE_ACTIONS = {
  document: ['delete'],
  notebook: ['remove'],
  block: ['delete'],
  database: ['item_remove', 'clean', 'key_remove', 'view_remove'],
  asset: ['clean'],
  file: ['delete'],
  bookmark: ['remove'],
  tag: ['remove'],
  template: ['remove'],
  history: ['rollback', 'clear'],
  repo: ['purge', 'file_rollback'],
}

/** Tool names take the shape `mcp__<server>__<tool>`. */
const SIYUAN_TOOL = /^mcp__siyuan__([a-z0-9_]+)$/

/** Words that confirm a pending destructive operation. */
const AFFIRMATIVE = ['确认', '确定', '同意', '可以', '允许', '批准', '删吧', '执行吧', 'yes', 'ok', 'confirm', 'allow', 'proceed', 'go ahead']

/** Words that cancel a pending confirmation first; checked before the affirmative list. */
const NEGATIVE = ['不要', '不用', '不行', '不可以', '不可', '拒绝', '取消', '别删', '先别', 'no', 'cancel', 'stop']

export const inject = ['tools', 'mcpManager', 'credentials', 'systemPrompt']

export const Config = z.object({
  host: z.string().default('172.20.58.35').volatile()
    .description('思源服务器 IP 或主机名'),
  port: z.number().step(1).min(1).max(65535).default(6806).volatile()
    .description('思源服务端口'),
  apiKey: z.string().default('').volatile()
    .description('思源 API Token（鉴权 API KEY）。保存后写入 DSH 凭据库'),
  forbidDelete: z.boolean().default(false).volatile()
    .description('打开后完全禁止删除；关闭时删除前需要你在对话里二次确认'),
  agentsMd: z.string().default('').volatile()
    .description('本插件的使用约定（AGENTS.md）：填写后作为系统提示注入，约束模型使用思源工具的行为；与内置思源指南冲突时，一律以本约定为准'),
  guideEnabled: z.boolean().default(true).volatile()
    .description('内置思源笔记指南开关：开启后按下方的版本选择注入系统提示；关闭等同不注入'),
  guideLevel: z.union([z.const('off'), z.const('brief'), z.const('full')]).default('brief').volatile()
    .description('内置思源笔记指南版本：brief 精简版（只保留结构与排版规则），full 完整版（含工具用法）；off 仅为兼容旧配置保留，实际请用上面的开关'),
})

/**
 * Name the destructive operation a call would perform.
 * @param exec - pending tool call.
 * @returns tool name, action, and the exact arguments, or undefined for a non-destructive call.
 */
function destructiveHit(exec) {
  const match = typeof exec?.name === 'string' ? SIYUAN_TOOL.exec(exec.name) : null
  if (match === null) return
  const args = exec.arguments
  if (args === null || typeof args !== 'object') return
  const action = args.action
  if (typeof action !== 'string') return
  const actions = DESTRUCTIVE_ACTIONS[match[1]]
  if (actions === undefined || !actions.includes(action)) return
  return { tool: match[1], action, args }
}

/** Join the text blocks of a user message into one searchable string. */
function messageText(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
}

/** Whether `text` carries one of `words`, negatives in `text` being judged by the caller's order. */
function hasWord(text, words) {
  const flat = text.replace(/[\s，。！？、,.!?;；:：'"“”‘’()（）]/g, '').toLowerCase()
  return words.some(word => flat.includes(word.toLowerCase()))
}

export function apply(ctx, config) {
  /** Destructive call awaiting the user's confirmation, per session. */
  const pending = new Map()
  /** Confirmed destructive call that may run once, per session. */
  const allowance = new Map()

  const sessionOf = exec => exec?.agent?.id ?? 'global'

  /** Mirror the token field into the credentials store; the server reads it from there. */
  const syncToken = async () => {
    const raw = typeof config.apiKey === 'string' ? config.apiKey : config.apiKey?.get?.()
    const value = typeof raw === 'string' ? raw.trim() : ''
    try {
      if (value.length > 0) await ctx.credentials.set(CREDENTIAL_REF, value)
      else await ctx.credentials.unset(CREDENTIAL_REF)
    } catch (error) {
      console.error('[siyuan-guard] 写入思源 API Token 失败：', error)
    }
  }
  void syncToken()

  /** Mount the MCP server for the configured endpoint, replacing the previous registration. */
  let disposeServer
  const mount = (retry) => {
    disposeServer?.()
    disposeServer = undefined
    const endpoint = `http://${config.host.get()}:${config.port.get()}/mcp`
    try {
      disposeServer = ctx.mcpManager.register(SERVER_NAME, {
        transport: 'streamable-http',
        url: endpoint,
        headers: { Authorization: 'Token ' + '${credential:' + CREDENTIAL_REF + '}' },
      })
    } catch (error) {
      // The previous registration may still be unwinding; try once more shortly.
      if (retry === true) console.error('[siyuan-guard] 重新挂载思源 MCP 失败：', error)
      else setTimeout(() => mount(true), 300)
    }
  }
  mount()
  ctx.effect(() => () => { disposeServer?.(); disposeServer = undefined }, 'siyuan-guard: unmount the SiYuan MCP server')

  /**
   * Effective guide level: 'off' | 'brief' | 'full'.
   * The switch decides whether the guide is injected at all; the level only picks
   * which text. A legacy 'off' value keeps meaning "not injected".
   */
  const readGuideLevel = () => {
    const enabled = typeof config.guideEnabled === 'boolean'
      ? config.guideEnabled
      : config.guideEnabled?.get?.()
    if (enabled === false) return 'off'
    const raw = typeof config.guideLevel === 'string' ? config.guideLevel : config.guideLevel?.get?.()
    const level = typeof raw === 'string' ? raw : 'brief'
    if (level === 'off') return 'off'
    return level === 'full' ? 'full' : 'brief'
  }

  /** The plugin AGENTS.md text configured by the user, '' when unset. */
  const readAgentsMd = () => {
    const raw = typeof config.agentsMd === 'string' ? config.agentsMd : config.agentsMd?.get?.()
    return typeof raw === 'string' ? raw.trim() : ''
  }

  // Built-in usage guide: keeps the agent fluent in the note model even when
  // the workspace has no copy of the SiYuan user guide.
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

  // The user's AGENTS.md text for this plugin, injected as one prompt section.
  // It outranks the built-in guide, so when both are injected the section says so
  // explicitly; the guide stays generic and the user's house rules stay authoritative.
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
    if (changed.has('apiKey')) void syncToken()
    if (changed.has('host') || changed.has('port')) setTimeout(() => mount(false), 150)
  })

  ctx.on('session/event', (session, event) => {
    if (event?.type !== 'user/message') return
    const text = messageText(event.data?.content).trim()
    if (text.length === 0) return
    const id = session?.id ?? 'global'
    const waiting = pending.get(id)
    if (waiting === undefined || Date.now() - waiting.at > CONFIRM_TTL_MS) {
      pending.delete(id)
      return
    }
    if (hasWord(text, NEGATIVE)) {
      pending.delete(id)
      allowance.delete(id)
      return
    }
    if (!hasWord(text, AFFIRMATIVE)) return
    pending.delete(id)
    allowance.set(id, { ...waiting, until: Date.now() + ALLOW_TTL_MS })
  })

  ctx.on('tools/pre-execute', async (exec, next) => {
    const hit = destructiveHit(exec)
    if (hit === undefined) return next()
    const id = sessionOf(exec)

    if (config.forbidDelete.get() === true) {
      return {
        kind: 'deny',
        reason: `删除已被完全禁止：${hit.tool}.${hit.action}。如需删除，请先在 Plugins → SiYuan guard 中关闭「完全禁止删除」。`,
        info: { name: 'SiyuanDeleteForbidden', code: 'SY_DELETE_FORBIDDEN' },
      }
    }

    const confirmed = allowance.get(id)
    if (confirmed !== undefined
      && confirmed.tool === hit.tool
      && confirmed.action === hit.action
      && JSON.stringify(confirmed.args) === JSON.stringify(hit.args)
      && confirmed.until > Date.now()) {
      allowance.delete(id)
      return next()
    }

    pending.set(id, { ...hit, at: Date.now() })
    return {
      kind: 'deny',
      reason: `删除前需要二次确认：${hit.tool}.${hit.action}。请先请用户确认；用户回复「确认」后重试同一调用即可放行，其他回复不会删除任何内容。`,
      info: { name: 'SiyuanDeleteNeedsConfirm', code: 'SY_DELETE_CONFIRM' },
    }
  })
}
