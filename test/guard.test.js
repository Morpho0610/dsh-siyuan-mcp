import assert from 'node:assert/strict'
import test from 'node:test'
import { DeleteGuard, destructiveHit, hasWord, messageText } from '../lib/guard.js'

function call(args, session = 's1') {
  return { name: 'mcp__siyuan__block', arguments: { ...args }, agent: { id: session } }
}

test('destructiveHit recognises known delete actions only', () => {
  assert.deepEqual(destructiveHit(call({ action: 'delete', id: 'x' })), {
    tool: 'block',
    action: 'delete',
    args: { action: 'delete', id: 'x' },
  })
  assert.equal(destructiveHit(call({ action: 'update', id: 'x' })), undefined)
  assert.equal(destructiveHit({ name: 'mcp__other__delete' }), undefined)
})

test('a confirmed delete is allowed exactly once for the same arguments', () => {
  const guard = new DeleteGuard({ now: () => 0 })
  const first = call({ action: 'delete', id: 'block-1' })
  assert.equal(guard.preExecute(first).kind, 'deny')
  assert.equal(guard.preExecute(first).kind, 'deny')

  guard.onUserMessage('s1', '确认')
  assert.equal(guard.preExecute(first), undefined)
  assert.equal(guard.preExecute(first).kind, 'deny')
})

test('confirmation does not allow a call with different arguments', () => {
  const guard = new DeleteGuard({ now: () => 0 })
  guard.preExecute(call({ action: 'delete', id: 'block-1' }))
  guard.onUserMessage('s1', '确认')
  assert.equal(guard.preExecute(call({ action: 'delete', id: 'block-2' })).kind, 'deny')
})

test('negative replies cancel a pending confirmation', () => {
  const guard = new DeleteGuard({ now: () => 0 })
  const first = call({ action: 'delete', id: 'block-1' })
  guard.preExecute(first)
  guard.onUserMessage('s1', '不要删除')
  assert.equal(guard.preExecute(first).kind, 'deny')
})

test('forbid mode always denies destructive calls', () => {
  const guard = new DeleteGuard()
  const denial = guard.preExecute(call({ action: 'delete', id: 'block-1' }), true)
  assert.equal(denial.kind, 'deny')
  assert.equal(denial.info.code, 'SY_DELETE_FORBIDDEN')
  assert.equal(guard.preExecute(call({ action: 'update', id: 'block-1' }), true), undefined)
})

test('confirmation and allowance expire', () => {
  let now = 0
  const guard = new DeleteGuard({ now: () => now })
  const first = call({ action: 'delete', id: 'block-1' })
  guard.preExecute(first)
  now = 10 * 60 * 1000 + 1
  guard.onUserMessage('s1', '确认')
  assert.equal(guard.preExecute(first).kind, 'deny')

  guard.onUserMessage('s1', '确认')
  assert.equal(guard.preExecute(first), undefined)

  guard.preExecute(first)
  guard.onUserMessage('s1', '确认')
  now += 5 * 60 * 1000 + 1
  assert.equal(guard.preExecute(first).kind, 'deny')
})

test('message parsing and keywords handle negatives first', () => {
  assert.equal(messageText([{ type: 'text', text: '确认' }, { type: 'image' }]), '确认')
  assert.equal(messageText(null), '')
  assert.equal(hasWord('确认删除', ['确认']), true)
  assert.equal(hasWord('不可以删除', ['可以']), true)
  assert.equal(hasWord('不可以删除', ['不可以']), true)
})
