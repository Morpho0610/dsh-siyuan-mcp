import assert from 'node:assert/strict'
import test from 'node:test'
import { buildEndpoint, parseAllowlist } from '../lib/endpoint.js'

test('default allowlist permits private LAN HTTP', () => {
  assert.equal(buildEndpoint({ host: '192.168.5.101', port: 6806 }).url, 'http://192.168.5.101:6806/mcp')
  assert.equal(buildEndpoint({ host: '10.0.0.8', port: 6806 }).url, 'http://10.0.0.8:6806/mcp')
  assert.equal(buildEndpoint({ host: '172.20.58.35', port: 6806 }).url, 'http://172.20.58.35:6806/mcp')
})

test('loopback HTTP works even with an empty allowlist', () => {
  assert.equal(buildEndpoint({ host: '127.0.0.1', port: 6806, httpAllowlist: '' }).url, 'http://127.0.0.1:6806/mcp')
  assert.equal(buildEndpoint({ host: 'localhost', port: 6806, httpAllowlist: '' }).url, 'http://localhost:6806/mcp')
  assert.equal(buildEndpoint({ host: '::1', port: 6806, httpAllowlist: '' }).url, 'http://[::1]:6806/mcp')
})

test('HTTP public addresses need an explicit allowlist entry', () => {
  const settings = { scheme: 'http', host: '203.0.113.5', port: 6806, httpAllowlist: '' }
  assert.throws(() => buildEndpoint(settings), /HTTP 只允许/)
  assert.equal(
    buildEndpoint({ ...settings, httpAllowlist: '203.0.113.5' }).url,
    'http://203.0.113.5:6806/mcp',
  )
})

test('HTTPS is allowed for any valid host', () => {
  assert.equal(
    buildEndpoint({ scheme: 'https', host: 'siyuan.example.com', port: 443, httpAllowlist: '' }).url,
    'https://siyuan.example.com/mcp',
  )
})

test('CIDR and hostname allowlist entries match', () => {
  assert.equal(
    buildEndpoint({ host: '192.168.5.101', port: 6806, httpAllowlist: '192.168.5.0/24' }).url,
    'http://192.168.5.101:6806/mcp',
  )
  assert.equal(
    buildEndpoint({ host: 'siyuan.lan', port: 6806, httpAllowlist: 'siyuan.lan' }).url,
    'http://siyuan.lan:6806/mcp',
  )
  assert.deepEqual(parseAllowlist('192.168.5.101, 10.0.0.0/8\nsiyuan.lan').entries, ['192.168.5.101', '10.0.0.0/8', 'siyuan.lan'])
})

test('invalid endpoint settings are rejected', () => {
  assert.throws(() => buildEndpoint({ host: 'http://127.0.0.1', port: 6806 }), /主机名/)
  assert.throws(() => buildEndpoint({ host: '127.0.0.1', port: 0 }), /端口/)
  assert.throws(() => buildEndpoint({ host: '127.0.0.1', port: 70000 }), /端口/)
  assert.throws(() => buildEndpoint({ host: '127.0.0.1', scheme: 'ftp' }), /协议/)
  assert.throws(() => parseAllowlist('192.168.0.0/33'), /白名单条目无效/)
  assert.throws(() => parseAllowlist('192.168.1.999'), /白名单条目无效/)
  assert.throws(() => parseAllowlist('bad_host'), /白名单条目无效/)
})
