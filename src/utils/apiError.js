import { Notification } from 'element-ui'

let lastNotificationKey = ''
let lastNotificationTime = 0

const HTTP_MESSAGES = {
  400: '请求参数不正确，请检查后重试。',
  401: '登录状态已失效，请重新登录。',
  403: '当前账号没有执行此操作的权限。',
  404: '请求的数据或接口不存在。',
  408: '请求超时，请稍后重试。',
  409: '当前数据状态不允许执行此操作。',
  429: '操作过于频繁，请稍后再试。',
  500: '系统处理失败，请稍后重试。',
  502: '外部服务未能完成本次操作。',
  503: '服务暂时不可用，请稍后重试。',
  504: '外部服务响应超时，请稍后重试。'
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function cleanText(value) {
  if (value === undefined || value === null) return ''
  return String(value).trim()
}

function transportMessage(message, status) {
  const normalized = cleanText(message).toLowerCase()
  if (normalized.indexOf('timeout') >= 0 || normalized.indexOf('timed out') >= 0) {
    return '请求超时，请稍后重试。'
  }
  if (normalized === 'network error' || normalized.indexOf('failed to fetch') >= 0) {
    return '网络连接失败，请检查网络后重试。'
  }
  if (status && HTTP_MESSAGES[status]) return HTTP_MESSAGES[status]
  if (normalized.indexOf('request failed with status code') === 0) {
    return '请求处理失败，请稍后重试。'
  }
  return cleanText(message) || '网络请求失败，请稍后重试。'
}

/**
 * Normalizes ResponseResult envelopes and HTTP errors for consistent UI feedback.
 */
export function createApiError(response, fallbackMessage) {
  const payload = response && isPlainObject(response.data) ? response.data : {}
  const status = response && response.status
  const backendMessage = cleanText(payload.message || payload.msg)
  const error = new Error(backendMessage || transportMessage(fallbackMessage, status))

  error.code = payload.code !== undefined ? payload.code : status
  error.status = status
  error.errorCode = cleanText(payload.errorCode || payload.error_code || payload.error)
  error.details = cleanText(payload.details || payload.detail)
  error.requestId = cleanText(payload.requestId || payload.request_id || payload.traceId || payload.trace_id)
  error.response = response
  error.isApiError = true
  return error
}

function notificationText(error) {
  const lines = [cleanText(error.message)]
  if (error.details && error.details !== error.message) {
    lines.push('详情：' + error.details)
  }

  const identifiers = []
  if (error.errorCode) identifiers.push('错误码：' + error.errorCode)
  if (error.requestId) identifiers.push('请求 ID：' + error.requestId)
  if (identifiers.length) lines.push(identifiers.join('　'))

  return lines.filter(Boolean).join('\n')
}

export function notifyApiError(error, config) {
  if (!error || (config && config.silentError)) return

  const text = notificationText(error)
  const key = [error.errorCode, error.requestId, text].join('|')
  const now = Date.now()
  // A failed batch request should produce one readable notice, not a toast storm.
  if (key === lastNotificationKey && now - lastNotificationTime < 1500) {
    error.notified = true
    return
  }
  lastNotificationKey = key
  lastNotificationTime = now

  Notification.error({
    title: '操作失败',
    message: text,
    customClass: 'api-error-notification',
    duration: error.details || error.requestId ? 10000 : 6000,
    showClose: true
  })
  error.notified = true
}
