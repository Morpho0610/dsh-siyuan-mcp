import assert from 'node:assert/strict'
import test from 'node:test'
import { registerSettingsRoute } from '../lib/settings-route.js'

const routePath = 'http://localhost/api/dsh-siyuan-mcp/settings'
const method = 'dsh-siyuan-mcp/settings'

function capture(handlers) {
  let route
  registerSettingsRoute({
    fetch: {
      register(value) {
        route = value
        return async () => {}
      },
    },
  }, handlers)
  return route
}

function request(payload, contentType = 'application/json') {
  return new Request(routePath, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: JSON.stringify({
      type: 'client-request',
      method,
      rpcId: 'rpc-1',
      payload,
    }),
  })
}

test('read reports token state without a token value', async () => {
  const route = capture({
    async read() { return { tokenConfigured: true, tokenWritable: true } },
  })
  const response = await route.fetch(request({ action: 'read' }))
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), {
    type: 'server-response',
    rpcId: 'rpc-1',
    result: { ok: true, value: { tokenConfigured: true, tokenWritable: true } },
  })
})

test('token and settings actions forward to the handlers', async () => {
  const seen = []
  const route = capture({
    async read() { return { tokenConfigured: false, tokenWritable: true } },
    async validate(settings) { seen.push(['validate', settings]) },
    async test(settings, token, signal) {
      seen.push(['test', settings, token, Boolean(signal)])
      return { endpoint: 'http://127.0.0.1:6806/mcp', version: '3.8.12', notebooks: 1 }
    },
    async saveToken(token) { seen.push(['saveToken', token]); return { tokenConfigured: true } },
  })
  const settings = { scheme: 'https', host: 'siyuan.example.com', port: 443, httpAllowlist: '' }
  let response = await route.fetch(request({ action: 'validate', settings }))
  assert.equal((await response.json()).result.ok, true)
  response = await route.fetch(request({ action: 'test', settings, token: 'secret' }))
  assert.equal((await response.json()).result.value.version, '3.8.12')
  response = await route.fetch(request({ action: 'saveToken', token: 'next-secret' }))
  assert.equal((await response.json()).result.ok, true)
  assert.deepEqual(seen.map(item => item[0]), ['validate', 'test', 'saveToken'])
  assert.equal(seen[1][1].host, 'siyuan.example.com')
  assert.equal(seen[1][2], 'secret')
  assert.equal(seen[1][3], true)
})

test('invalid actions and malformed requests are reported', async () => {
  const route = capture({
    async read() { return { tokenConfigured: false, tokenWritable: true } },
  })
  let response = await route.fetch(request({ action: 'bogus' }))
  let body = await response.json()
  assert.equal(body.result.ok, false)
  assert.equal(body.result.error.code, 'siyuan/invalidRequest')

  response = await route.fetch(request({ action: 'removeToken' }))
  body = await response.json()
  assert.equal(body.result.ok, false)
  assert.equal(body.result.error.code, 'siyuan/invalidRequest')

  response = await route.fetch(request({ action: 'validate', settings: { host: 'x' } }))
  body = await response.json()
  assert.equal(body.result.ok, false)

  response = await route.fetch(request({ action: 'read' }, 'text/plain'))
  assert.equal(response.status, 415)

  response = await route.fetch(new Request(routePath, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'nope' }))
  assert.equal(response.status, 400)
})

test('handler failures are wrapped as RPC errors', async () => {
  const route = capture({
    async read() { throw new Error('boom') },
  })
  const response = await route.fetch(request({ action: 'read' }))
  const body = await response.json()
  assert.equal(body.result.ok, false)
  assert.equal(body.result.error.code, 'siyuan/unavailable')
  assert.equal(body.result.error.message, '无法完成思源连接操作')
})
