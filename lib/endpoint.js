import { BlockList, isIP } from 'node:net'

/** Allow private LAN HTTP ranges by default; loopback is always allowed. */
export const DEFAULT_HTTP_ALLOWLIST = '192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12'

export class SettingsError extends Error {
  constructor(message, code = 'invalidSettings') {
    super(message)
    this.name = 'SettingsError'
    this.code = code
  }
}

function hostnameLike(value) {
  return /^(?=.{1,253}$)([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/.test(value)
}

function stripBrackets(value) {
  return value.startsWith('[') && value.endsWith(']') ? value.slice(1, -1) : value
}

function normalizeHost(raw) {
  let host = String(raw ?? '').trim()
  if (host.length === 0) {
    throw new SettingsError('请填写思源服务器 IP 或主机名', 'invalidHost')
  }
  if (/[\s/?#@]/.test(host)) {
    throw new SettingsError('主机名不要包含协议、路径、查询参数或 @', 'invalidHost')
  }
  host = stripBrackets(host)
  if (host.length > 253) {
    throw new SettingsError('主机名过长', 'invalidHost')
  }
  if (isIP(host) === 0 && !hostnameLike(host)) {
    throw new SettingsError('主机名格式不正确；IPv6 地址可写成 [::1] 或 ::1', 'invalidHost')
  }
  return host
}

/**
 * Parse the HTTP allowlist. Entries may be IP addresses, CIDR ranges, or
 * hostnames. Whitespace, commas and semicolons all separate entries.
 */
export function parseAllowlist(raw = '') {
  const blockList = new BlockList()
  const names = new Set()
  const entries = []
  const tokens = String(raw ?? '')
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean)

  for (const token of tokens) {
    const entry = stripBrackets(token)
    if (entry.includes('/')) {
      const slash = entry.lastIndexOf('/')
      const address = entry.slice(0, slash)
      const prefixText = entry.slice(slash + 1)
      const version = isIP(address)
      const prefix = Number(prefixText)
      const max = version === 4 ? 32 : version === 6 ? 128 : -1
      if (version === 0 || !/^\d+$/.test(prefixText) || prefix < 0 || prefix > max) {
        throw new SettingsError(`白名单条目无效：${token}`, 'invalidAllowlist')
      }
      blockList.addSubnet(address, prefix, version === 4 ? 'ipv4' : 'ipv6')
      entries.push(token)
      continue
    }
    const version = isIP(entry)
    if (version !== 0) {
      blockList.addAddress(entry, version === 4 ? 'ipv4' : 'ipv6')
      entries.push(token)
      continue
    }
    if (/^[0-9.]+$/.test(entry) || !hostnameLike(entry)) {
      throw new SettingsError(`白名单条目无效：${token}`, 'invalidAllowlist')
    }
    names.add(entry.toLowerCase())
    entries.push(token)
  }

  return { blockList, names, entries }
}

function isLoopback(hostname) {
  const host = stripBrackets(hostname).replace(/\.$/, '').toLowerCase()
  if (host === 'localhost') return true
  const version = isIP(host)
  if (version === 4) return host.startsWith('127.')
  if (version === 6) return host === '::1'
  return false
}

/**
 * Build and validate the SiYuan MCP endpoint.
 * HTTPS is allowed for any valid host. HTTP is only allowed for loopback or
 * hosts explicitly matched by the allowlist.
 */
export function buildEndpoint({ scheme = 'http', host, port = 6806, httpAllowlist = DEFAULT_HTTP_ALLOWLIST } = {}) {
  const protocol = String(scheme ?? 'http').trim().toLowerCase()
  if (protocol !== 'http' && protocol !== 'https') {
    throw new SettingsError('协议只能是 http 或 https', 'invalidScheme')
  }
  const normalizedHost = normalizeHost(host)
  const portNumber = Number(port)
  if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
    throw new SettingsError('端口需要 1–65535 之间的整数', 'invalidPort')
  }

  const authority = isIP(normalizedHost) === 6 ? `[${normalizedHost}]` : normalizedHost
  let url
  try {
    url = new URL(`${protocol}://${authority}:${portNumber}/mcp`)
  } catch {
    throw new SettingsError('无法组成有效的思源 MCP 地址', 'invalidSettings')
  }
  const canonicalHost = stripBrackets(url.hostname)
  if (protocol === 'http' && !isLoopback(canonicalHost)) {
    const { blockList, names } = parseAllowlist(httpAllowlist)
    const version = isIP(canonicalHost)
    const allowedByAddress = version !== 0 && blockList.check(canonicalHost, version === 4 ? 'ipv4' : 'ipv6')
    const allowedByName = version === 0 && names.has(canonicalHost.replace(/\.$/, '').toLowerCase())
    if (!allowedByAddress && !allowedByName) {
      throw new SettingsError(
        `HTTP 只允许本机回环地址或白名单中的 IP/CIDR/主机名；请把 ${canonicalHost} 加入白名单，或改用 HTTPS`,
        'httpNotAllowed',
      )
    }
  }
  return { url: url.href, scheme: protocol, host: canonicalHost, port: portNumber }
}
