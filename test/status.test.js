import assert from 'node:assert/strict'
import test from 'node:test'
import { testSiYuanConnection } from '../lib/status.js'

const local = { scheme: 'http', host: '127.0.0.1', port: 6806, httpAllowlist: '' }

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('successful test reports version and notebook count', async () => {
  const requests = []
  const fetchImpl = async (url, init) => {
    requests.push({ url, init })
    if (url.endsWith('/api/system/version')) return json({ code: 0, data: '3.8.12' })
    if (url.endsWith('/api/notebook/lsNotebooks')) return json({ code: 0, data: { notebooks: [{}, {}] } })
    throw new Error(`unexpected URL ${url}`)
  }
  const result = await testSiYuanConnection(local, 'test-token', { fetchImpl })
  assert.deepEqual(result, {
    endpoint: 'http://127.0.0.1:6806/mcp',
    version: '3.8.12',
    notebooks: 2,
  })
  assert.equal(requests[0].url, 'http://127.0.0.1:6806/api/system/version')
  assert.equal(requests[0].init.headers.Authorization, 'Token test-token')
  assert.equal(requests[0].init.redirect, 'error')
})

test('unauthorized responses are reported as denied', async () => {
  await assert.rejects(
    testSiYuanConnection(local, 'bad-token', {
      fetchImpl: async () => json({ code: -1, msg: 'Auth failed' }, 401),
    }),
    error => error.code === 'denied',
  )
})

test('network failures, timeouts and API errors are classified', async () => {
  await assert.rejects(
    testSiYuanConnection(local, 'token', {
      fetchImpl: async () => { throw new TypeError('fetch failed') },
    }),
    error => error.code === 'unreachable',
  )
  await assert.rejects(
    testSiYuanConnection(local, 'token', {
      fetchImpl: async () => { const error = new Error('timeout'); error.name = 'TimeoutError'; throw error },
    }),
    error => error.code === 'timeout',
  )
  await assert.rejects(
    testSiYuanConnection(local, 'token', {
      fetchImpl: async () => json({ code: -1, msg: 'failed' }),
    }),
    error => error.code === 'apiError',
  )
})

test('missing token and disallowed HTTP hosts fail before a request', async () => {
  let requested = false
  await assert.rejects(
    testSiYuanConnection(local, '', { fetchImpl: async () => { requested = true } }),
    error => error.code === 'missingToken',
  )
  await assert.rejects(
    testSiYuanConnection({ ...local, host: '203.0.113.5' }, 'token', { fetchImpl: async () => { requested = true } }),
    error => error.code === 'httpNotAllowed',
  )
  assert.equal(requested, false)
})
