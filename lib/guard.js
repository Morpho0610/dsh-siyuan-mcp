/**
 * Delete protection for SiYuan MCP tools.
 *
 * The default mode denies a destructive call once and asks the user to confirm
 * in the conversation. Confirming allows one retry with the exact same
 * tool/action/arguments. The other mode rejects every destructive call.
 */

/** Destructive `action` values per SiYuan MCP tool. */
export const DESTRUCTIVE_ACTIONS = {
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
export const SIYUAN_TOOL = /^mcp__siyuan__([a-z0-9_]+)$/

/** Words that confirm a pending destructive operation. */
export const AFFIRMATIVE = ['确认', '确定', '同意', '可以', '允许', '批准', '删吧', '执行吧', 'yes', 'ok', 'confirm', 'allow', 'proceed', 'go ahead']

/** Words that cancel a pending confirmation; checked before the affirmative list. */
export const NEGATIVE = ['不要', '不用', '不行', '不可以', '不可', '拒绝', '取消', '别删', '先别', 'no', 'cancel', 'stop']

/** Name the destructive operation a call would perform. */
export function destructiveHit(exec) {
  const match = typeof exec?.name === 'string' ? SIYUAN_TOOL.exec(exec.name) : null
  if (match === null) return undefined
  const args = exec.arguments
  if (args === null || typeof args !== 'object') return undefined
  const action = args.action
  if (typeof action !== 'string') return undefined
  const actions = DESTRUCTIVE_ACTIONS[match[1]]
  if (actions === undefined || !actions.includes(action)) return undefined
  return { tool: match[1], action, args }
}

/** Join the text blocks of a user message into one searchable string. */
export function messageText(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
}

export function hasWord(text, words) {
  const flat = text.replace(/[\s，。！？、,.!?;；:：'"“”‘’()（）]/g, '').toLowerCase()
  return words.some(word => flat.includes(word.toLowerCase()))
}

export class DeleteGuard {
  constructor({ now = () => Date.now(), confirmTtlMs = 10 * 60 * 1000, allowTtlMs = 5 * 60 * 1000 } = {}) {
    this.now = now
    this.confirmTtlMs = confirmTtlMs
    this.allowTtlMs = allowTtlMs
    /** Destructive call awaiting the user's confirmation, per session. */
    this.pending = new Map()
    /** Confirmed destructive call that may run once, per session. */
    this.allowance = new Map()
  }

  static sessionOf(exec) {
    return exec?.agent?.id ?? 'global'
  }

  /** Record a real user message; confirmation only happens here, never from model text. */
  onUserMessage(sessionId, text) {
    if (typeof text !== 'string' || text.trim().length === 0) return
    const id = sessionId ?? 'global'
    const waiting = this.pending.get(id)
    if (waiting === undefined || this.now() - waiting.at > this.confirmTtlMs) {
      this.pending.delete(id)
      return
    }
    if (hasWord(text, NEGATIVE)) {
      this.pending.delete(id)
      this.allowance.delete(id)
      return
    }
    if (!hasWord(text, AFFIRMATIVE)) return
    this.pending.delete(id)
    this.allowance.set(id, { ...waiting, until: this.now() + this.allowTtlMs })
  }

  /**
   * Decide a destructive call. Returns a pre-execute denial, or undefined when
   * the call may proceed.
   */
  preExecute(exec, forbidDelete = false) {
    const hit = destructiveHit(exec)
    if (hit === undefined) return undefined
    const id = DeleteGuard.sessionOf(exec)

    if (forbidDelete) {
      return {
        kind: 'deny',
        reason: `删除已被完全禁止：${hit.tool}.${hit.action}。如需删除，请先在 Plugins → SiYuan guard 中关闭「完全禁止删除」。`,
        info: { name: 'SiyuanDeleteForbidden', code: 'SY_DELETE_FORBIDDEN' },
      }
    }

    const confirmed = this.allowance.get(id)
    if (confirmed !== undefined
      && confirmed.tool === hit.tool
      && confirmed.action === hit.action
      && JSON.stringify(confirmed.args) === JSON.stringify(hit.args)
      && confirmed.until > this.now()) {
      this.allowance.delete(id)
      return undefined
    }

    this.pending.set(id, { ...hit, at: this.now() })
    return {
      kind: 'deny',
      reason: `删除前需要二次确认：${hit.tool}.${hit.action}。请先请用户确认；用户回复「确认」后重试同一调用即可放行，其他回复不会删除任何内容。`,
      info: { name: 'SiyuanDeleteNeedsConfirm', code: 'SY_DELETE_CONFIRM' },
    }
  }
}
