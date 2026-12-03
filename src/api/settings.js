import request from '@/utils/axios'

export function getPackingCost() {
  return request({ url: '/api/settings/packing-cost', method: 'get' })
}

export function savePackingCost(data) {
  return request({ url: '/api/settings/packing-cost', method: 'put', data })
}

export const getWecomSettings = () => request({ url: '/api/settings/wecom' })
export const saveWecomSettings = data => request({ url: '/api/settings/wecom', method: 'put', data })
export const testWecomSettings = () => request({ url: '/api/settings/wecom/test', method: 'post', timeout: 20000 })
export const getSettingsManager = tenant => request({ url: `/api/settings/managers/${encodeURIComponent(tenant)}` })
export const setSettingsManager = (tenant, staffCode) => request({
  url: `/api/settings/managers/${encodeURIComponent(tenant)}`, method: 'put', data: { staffCode }
})
