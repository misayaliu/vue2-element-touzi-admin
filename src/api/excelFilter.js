import request from '@/utils/axios'
import { appUrl } from '@/utils/env'
import { getToken } from '@/utils/auth'

export function filterExcel(file, keywords) {
  const data = new FormData()
  data.append('file', file)
  data.append('keywords', keywords.join('\n'))
  return request({
    url: '/api/excel-filter/filter',
    method: 'post',
    data,
    timeout: 120000
  })
}

export async function exportFilteredExcel(file, keywords) {
  const data = new FormData()
  data.append('file', file)
  data.append('keywords', keywords.join('\n'))
  const token = getToken('Token')
  const response = await fetch(`${String(appUrl || '').replace(/\/$/, '')}/api/excel-filter/export`, {
    method: 'POST',
    body: data,
    credentials: 'include',
    headers: token ? { Authorization: `Token ${token}` } : {}
  })
  if (!response.ok) {
    const text = await response.text()
    let message = `Excel 导出失败（HTTP ${response.status}）`
    try {
      const body = JSON.parse(text)
      message = body.message || body.details || message
    } catch (ignored) {
      if (text) message = text.slice(0, 300)
    }
    throw new Error(message)
  }
  return {
    blob: await response.blob(),
    fileName: responseFileName(response.headers.get('content-disposition'))
  }
}

function responseFileName(contentDisposition) {
  const value = String(contentDisposition || '')
  const utf8 = value.match(/filename\*=UTF-8''([^;]+)/i)
  if (utf8) {
    try { return decodeURIComponent(utf8[1].replace(/^"|"$/g, '')) } catch (ignored) { return '' }
  }
  const plain = value.match(/filename="?([^";]+)"?/i)
  return plain ? plain[1] : ''
}
