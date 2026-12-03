import request from '@/utils/axios'

const fulfillment = '/api/fulfillment/ozon'
const shopPath = shop => `${fulfillment}/shops/${encodeURIComponent(shop)}`

export const getOzonStores = () => request({ url: `${fulfillment}/shops`, method: 'get' })
export const getOzonShopSettings = () => request({ url: '/api/ozon/shops', method: 'get' })
export const saveOzonShop = (id, data) => request({ url: `/api/ozon/shops/${encodeURIComponent(id)}`, method: 'put', data, timeout: 20000 })
export const pauseOzonShop = id => request({ url: `/api/ozon/shops/${encodeURIComponent(id)}/pause`, method: 'put' })
export const syncOzonOrders = (shop, data) => request({ url: `${shopPath(shop)}/sync`, method: 'post', data, timeout: 90000 })
export const listOzonCarriages = (shop, day) => request({
  url: `${shopPath(shop)}/carriages`, method: 'get', params: { day }, timeout: 120000
})
export const ozonCarriage = (shop, suffix, data, file = false) => request({
  url: `${shopPath(shop)}/carriages${suffix}`, method: 'post', data, timeout: 120000,
  ...(file ? { responseType: 'blob', rawResponse: true } : {})
})
export const ozonOrder = (order, suffix = '', method = 'get', data, silentError = false) => request({
  url: `${shopPath(order.shopId)}/orders/${encodeURIComponent(order.orderId)}${suffix}`,
  method, data, timeout: 65000, silentError
})

