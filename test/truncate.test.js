import assert from 'node:assert/strict'
import test from 'node:test'
import { READ_LIMIT, truncateContent } from '../lib/truncate.js'

test('short content is returned unchanged', () => {
  const content = [{ type: 'text', text: 'short' }]
  assert.equal(truncateContent(content, 10), content)
  assert.equal(truncateContent(content, READ_LIMIT), content)
})

test('long text is capped with a notice', () => {
  const content = [{ type: 'text', text: 'a'.repeat(20) }]
  const out = truncateContent(content, 5)
  assert.equal(out.length, 1)
  assert.ok(out[0].text.startsWith('aaaaa'))
  assert.match(out[0].text, /内容已截断/)
  assert.equal(content[0].text.length, 20)
})

test('truncation does not leave a lone surrogate', () => {
  const out = truncateContent([{ type: 'text', text: '😀😀😀' }], 1)
  assert.equal(out[0].text.isWellFormed(), true)
})

test('non-text blocks survive before truncation and are dropped after it', () => {
  const content = [
    { type: 'image', data: 'x' },
    { type: 'text', text: '1234567890' },
    { type: 'text', text: 'later' },
  ]
  const out = truncateContent(content, 4)
  assert.equal(out.filter(block => block.type === 'image').length, 1)
  assert.ok(out.every(block => block.type !== 'text' || !block.text.includes('later')))
})
