import { SettingsError } from './endpoint.js'

/** Credentials-store reference that holds the SiYuan API token. */
export const TOKEN_REF = 'SIYUAN_MCP_TOKEN'

/** Check that a token is a non-empty, header-safe string. */
export function normalizeToken(raw) {
  const token = typeof raw === 'string' ? raw.trim() : ''
  if (token.length === 0) {
    throw new SettingsError('请填入思源 API Token', 'missingToken')
  }
  if (token.length > 4096 || !/^[!-~]+$/.test(token)) {
    throw new SettingsError('Token 格式不正确', 'invalidToken')
  }
  return token
}

/** Resolve the token from the credentials store (and its environment fallback). */
export async function resolveToken(credentials) {
  const hit = await credentials.resolve(TOKEN_REF)
  return typeof hit?.value === 'string' ? hit.value.trim() : ''
}
