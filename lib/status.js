import { buildEndpoint, SettingsError } from './endpoint.js'
import { normalizeToken } from './token.js'

async function callSiYuan(origin, path, token, signal, fetchImpl) {
  let response
  try {
    response = await fetchImpl(`${origin}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${token}`,
      },
      body: '{}',
      signal,
      redirect: 'error',
    })
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      throw new SettingsError('连接思源超时', 'timeout')
    }
    if (error?.name === 'AbortError') {
      throw new SettingsError('连接测试已取消', 'aborted')
    }
    throw new SettingsError('无法连接思源，请确认思源正在运行且地址可从 DSH 宿主访问', 'unreachable')
  }

  if (response.status === 401 || response.status === 403) {
    throw new SettingsError('思源拒绝访问：Token 无效或工作空间无权限', 'denied')
  }
  if (!response.ok) {
    throw new SettingsError(`思源接口返回 HTTP ${response.status}`, 'httpError')
  }
  let body
  try {
    body = await response.json()
  } catch {
    throw new SettingsError('思源返回了无法解析的响应', 'invalidResponse')
  }
  if (body === null || typeof body !== 'object' || body.code !== 0) {
    const message = typeof body?.msg === 'string' && body.msg.length > 0 ? body.msg : `${body?.code}`
    throw new SettingsError(`思源接口错误：${message}`, 'apiError')
  }
  return body.data
}

/** Test the SiYuan REST API with the configured address and token. */
export async function testSiYuanConnection(settings, token, { signal, fetchImpl = fetch, timeoutMs = 10_000 } = {}) {
  const endpoint = buildEndpoint(settings)
  const normalizedToken = normalizeToken(token)
  const origin = new URL(endpoint.url).origin
  const deadline = AbortSignal.timeout(timeoutMs)
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline

  const version = await callSiYuan(origin, '/api/system/version', normalizedToken, requestSignal, fetchImpl)
  const notebookData = await callSiYuan(origin, '/api/notebook/lsNotebooks', normalizedToken, requestSignal, fetchImpl)
  return {
    endpoint: endpoint.url,
    version: typeof version === 'string' ? version : String(version?.version ?? ''),
    notebooks: Array.isArray(notebookData?.notebooks) ? notebookData.notebooks.length : 0,
  }
}
