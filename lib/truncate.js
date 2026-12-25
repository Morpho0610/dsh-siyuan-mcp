/** Maximum number of text characters returned for one SiYuan MCP tool result. */
export const READ_LIMIT = 40_000

function notice(limit) {
  return `\n\n[内容已截断：只显示前 ${limit} 个字符。请缩小范围后分段读取。]`
}

/**
 * Cap the text blocks of a tool result. Non-text blocks are kept only while
 * there is no truncation. Returns the original array when nothing was cut.
 */
export function truncateContent(content, limit = READ_LIMIT) {
  if (!Array.isArray(content)) return content
  let remaining = Number.isFinite(limit) && limit >= 0 ? Math.floor(limit) : READ_LIMIT
  let truncated = false
  const out = []

  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string') {
      if (truncated) continue
      if (block.text.length <= remaining) {
        out.push(block)
        remaining -= block.text.length
        continue
      }
      const head = block.text.slice(0, remaining).toWellFormed()
      out.push({ ...block, text: head + notice(limit) })
      truncated = true
      remaining = 0
      continue
    }
    if (!truncated) out.push(block)
  }

  return truncated ? out : content
}
