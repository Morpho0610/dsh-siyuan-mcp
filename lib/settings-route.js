import { SettingsError } from './endpoint.js'

const method = 'dsh-siyuan-mcp/settings'

function isSettingsDraft(draft) {
  return draft !== null && typeof draft === 'object'
    && (draft.scheme === 'http' || draft.scheme === 'https')
    && typeof draft.host === 'string' && draft.host.length <= 512
    && (typeof draft.port === 'number' || typeof draft.port === 'string')
    && typeof draft.httpAllowlist === 'string' && draft.httpAllowlist.length <= 8192
}

function validTokenDraft(value) {
  return value === undefined || (typeof value === 'string' && value.length <= 4096)
}

/**
 * Register the authenticated settings endpoint used by the plugin row's UI.
 * The route never returns a token value.
 */
export function registerSettingsRoute(connection, handlers) {
  return connection.fetch.register({
    path: `/api/${method}`,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') {
        return new Response(null, { status: 415 })
      }
      let message
      try {
        message = await request.json()
      } catch {
        return new Response(null, { status: 400 })
      }
      if (message?.type !== 'client-request' || message.method !== method || typeof message.rpcId !== 'string') {
        return new Response(null, { status: 400 })
      }
      const reply = (result) => Response.json({ type: 'server-response', rpcId: message.rpcId, result }, {
        headers: { 'Cache-Control': 'no-store' },
      })
      const payload = message.payload ?? {}
      try {
        let value
        if (payload.action === 'read') {
          value = await handlers.read()
        } else if (payload.action === 'validate' && isSettingsDraft(payload.settings)) {
          await handlers.validate(payload.settings)
          value = null
        } else if (payload.action === 'test' && isSettingsDraft(payload.settings) && validTokenDraft(payload.token)) {
          value = await handlers.test(payload.settings, payload.token, request.signal)
        } else if (payload.action === 'saveToken' && validTokenDraft(payload.token) && typeof payload.token === 'string') {
          value = await handlers.saveToken(payload.token)
        } else {
          throw new SettingsError('请输入有效的连接配置', 'invalidRequest')
        }
        return reply({ ok: true, value })
      } catch (error) {
        return reply({
          ok: false,
          error: {
            code: `siyuan/${error instanceof SettingsError ? error.code : 'unavailable'}`,
            message: error instanceof SettingsError ? error.message : '无法完成思源连接操作',
            details: {},
          },
        })
      }
    },
  })
}
