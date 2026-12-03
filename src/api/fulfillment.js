import request from '@/utils/axios'

const base = '/api/fulfillment/tiktok'
const orderPath = order => `${base}/shops/${encodeURIComponent(order.shopId)}/orders/${encodeURIComponent(order.orderId)}`
const packagePath = (order, packageId) => `${orderPath(order)}/packages/${encodeURIComponent(packageId)}`

export const fulfillmentQueue = orderId => request({ url: `${base}/orders`, method: 'get', params: { orderId: orderId || undefined } })
export const fulfillmentDetails = (order, silentError = false) => request({ url: orderPath(order), method: 'get', timeout: 40000, silentError })
export const fulfillmentProviders = order => request({ url: `${orderPath(order)}/providers`, method: 'get', timeout: 65000 })
export const fulfillmentLabelOptions = (order, data) =>
  request({ url: `${orderPath(order)}/label-options`, method: 'post', data, timeout: 80000 })
export const purchaseFulfillmentLabel = (order, data) =>
  request({ url: `${orderPath(order)}/label-purchase`, method: 'post', data, timeout: 150000 })
export const fulfillmentLabel = (order, packageId, silentError = false) => request({
  url: `${packagePath(order, packageId)}/label`, method: 'get', timeout: 65000, silentError
})
export const packFulfillment = (order, packageId) => request({ url: `${packagePath(order, packageId)}/packed`, method: 'put', timeout: 40000 })
export const shipFulfillment = (order, packageId, data) =>
  request({ url: `${packagePath(order, packageId)}/ship`, method: 'post', data, timeout: 100000 })

export function shopeeFulfillment(order, path = '', method = 'get', data, file = false, silentError = false) {
  const prefix = `/api/fulfillment/shopee/shops/${encodeURIComponent(order.shopId)}/orders/${encodeURIComponent(order.orderId)}`
  return request({ url: prefix + path, method, data, timeout: 120000, silentError,
    ...(file ? { responseType: 'blob', rawResponse: true } : {}) })
}

export const shopeeOrderTracking = (order, packageId) => shopeeFulfillment(order,
  '/tracking' + (packageId ? '?packageId=' + encodeURIComponent(packageId) : ''), 'get', undefined, false, true)

const orderWorkspace = order => '/api/fulfillment/orders/' + [order.platform, order.shopId, order.orderId].map(encodeURIComponent).join('/')
const localLabel = order => `${orderWorkspace(order)}/label-file`

export const getOrderNotes = order => request({ url: `${orderWorkspace(order)}/notes`, method: 'get' })
export const translateBuyerRemark = order => request({
  url: `${orderWorkspace(order)}/buyer-remark/translation`, method: 'post', timeout: 45000
})
export const getOrderPageSize = () => request({ url: '/api/fulfillment/orders/page-size', method: 'get', timeout: 4000, silentError: true })
export const saveOrderPageSize = size => request({ url: '/api/fulfillment/orders/page-size', method: 'put', data: { size } })
export const appendOrderNotes = data => request({ url: '/api/fulfillment/orders/notes/batch', method: 'post', data })

export const uploadedLabel = order => request({ url: localLabel(order), method: 'get', silentError: true })
export function uploadLabel(order, file, labelNumber) {
  const data = new FormData()
  data.append('file', file)
  if (labelNumber) data.append('labelNumber', labelNumber)
  return request({ url: localLabel(order), method: 'put', data, timeout: 90000, silentError: true })
}
export const downloadUploadedLabel = order => request({ url: `${localLabel(order)}/pdf`, method: 'get', responseType: 'blob', rawResponse: true })
export const printLabelFiles = data => request({ url: '/api/fulfillment/orders/label-files/print', method: 'post', data,
  timeout: 180000, responseType: 'blob', rawResponse: true, silentError: true })
