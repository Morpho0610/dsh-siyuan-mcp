import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../index.js'

const field = value => ({ get: () => value })

function fakeConfig(overrides = {}) {
  return {
    scheme: field('http'),
    host: field('127.0.0.1'),
    port: field(6806),
    httpAllowlist: field(''),
    apiKey: field(''),
    forbidDelete: field(false),
    agentsMd: field(''),
    guideEnabled: field(true),
    guideLevel: field('brief'),
    ...overrides,
  }
}

function fakeContext() {
  const handlers = new Map()
  const routes = []
  const commands = []
  const promptSections = []
  const registrations = []
  const disposers = []
  let fetched = 0

  const ctx = {
    fiber: undefined,
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
    on(event, listener) { handlers.set(event, listener) },
    get() { return undefined },
    inject(deps, callback) {
      callback({
        effect: ctx.effect,
        connection: {
          fetch: {
            register(route) {
              routes.push(route)
              return async () => {}
            },
          },
        },
        commands: {
          register(definition) {
            commands.push(definition)
            return () => {}
          },
        },
      })
    },
    credentials: {
      async resolve() { return { value: 'test-token' } },
      async describe() { return { configured: true, writable: true } },
      async set() {},
      async unset() {},
    },
    systemPrompt: {
      section(section) {
        promptSections.push(section)
        return () => {}
      },
    },
    mcpManager: {
      register(name, entry) {
        registrations.push({ name, entry })
        return () => {}
      },
      list() {
        return [{ name: 'siyuan', status: { state: 'connected', toolCount: 5 } }]
      },
    },
  }

  return {
    ctx,
    handlers,
    routes,
    commands,
    promptSections,
    registrations,
    disposers,
    get fetched() { return fetched },
    countFetch() { fetched++ },
  }
}

test('apply mounts SiYuan, registers hooks, the settings route and the status command', () => {
  const fake = fakeContext()
  apply(fake.ctx, fakeConfig())

  assert.equal(fake.registrations.length, 1)
  assert.equal(fake.registrations[0].name, 'siyuan')
  assert.equal(fake.registrations[0].entry.url, 'http://127.0.0.1:6806/mcp')
  assert.equal(fake.registrations[0].entry.headers.Authorization, 'Token ${credential:SIYUAN_MCP_TOKEN}')
  assert.equal(fake.routes[0].path, '/api/dsh-siyuan-mcp/settings')
  assert.equal(fake.commands[0].name, 'siyuan-status')
  assert.equal(fake.promptSections.length, 2)
  assert.ok(fake.handlers.has('tools/pre-execute'))
  assert.ok(fake.handlers.has('tools/post-execute'))
  for (const dispose of fake.disposers) dispose()
})

test('the post-execute hook truncates SiYuan tool results', async () => {
  const fake = fakeContext()
  apply(fake.ctx, fakeConfig())
  const hook = fake.handlers.get('tools/post-execute')
  const result = await hook(
    { name: 'mcp__siyuan__block' },
    { isError: false, content: [{ type: 'text', text: 'x'.repeat(50_000) }] },
    async () => ({ kind: 'accept' }),
  )
  assert.equal(result.kind, 'accept')
  assert.match(result.content[0].text, /内容已截断/)
  assert.ok(result.content[0].text.length < 50_000)
  for (const dispose of fake.disposers) dispose()
})

test('the pre-execute hook denies destructive calls in the default mode', async () => {
  const fake = fakeContext()
  apply(fake.ctx, fakeConfig())
  const hook = fake.handlers.get('tools/pre-execute')
  const call = { name: 'mcp__siyuan__block', arguments: { action: 'delete', id: 'block-1' }, agent: { id: 's1' } }
  const denied = await hook(call, async () => ({ kind: 'allow' }))
  assert.equal(denied.kind, 'deny')
  const allowed = await hook(
    { name: 'mcp__siyuan__block', arguments: { action: 'update', id: 'block-1' }, agent: { id: 's1' } },
    async () => ({ kind: 'allow' }),
  )
  assert.deepEqual(allowed, { kind: 'allow' })
  for (const dispose of fake.disposers) dispose()
})

test('the status command reports version, notebooks and MCP tools', async () => {
  const fake = fakeContext()
  apply(fake.ctx, fakeConfig())
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    fake.countFetch()
    if (String(url).endsWith('/api/system/version')) {
      return new Response(JSON.stringify({ code: 0, data: '3.8.12' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({ code: 0, data: { notebooks: [{}, {}] } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  try {
    const result = await fake.commands[0].handler({ signal: new AbortController().signal })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /3\.8\.12/)
    assert.match(result.text, /2 个笔记本/)
    assert.match(result.text, /5 个工具/)
    assert.equal(fake.fetched, 2)
  } finally {
    globalThis.fetch = originalFetch
    for (const dispose of fake.disposers) dispose()
  }
})
