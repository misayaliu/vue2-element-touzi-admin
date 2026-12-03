import request from '@/utils/axios'
import { appUrl } from '@/utils/env'
import { adminCsrfHeaders } from '@/api/tenantAccounts'

const stockPath = '/api/warehouse/stock'
const warehouseRoot = '/api/warehouse'
const stockroomRoot = scope => '/api/warehouse-network/stockroom/' + [scope.linkId, scope.siteId].map(encodeURIComponent).join('/')
const scopedPath = (url, scope) => scope ? stockroomRoot(scope) + url.slice(warehouseRoot.length) : url
const warehouseRequest = async (options, scope) => request({ ...options, url: scopedPath(options.url, scope),
  ...(scope && options.method !== 'get' ? { headers: await adminCsrfHeaders() } : {}) })
const warehouseMedia = (url, scope) => (appUrl || '').replace(/\/$/, '') + scopedPath(url, scope)
export const warehouseSkuPhotoUrl = (sku, scope) => warehouseMedia(`/api/warehouse/sku-photo?sku=${encodeURIComponent(sku)}`, scope)
const movementsPath = '/api/warehouse/movements'
const orderPath = order => '/api/fulfillment/orders/' + [order.platform, order.shopId, order.orderId].map(encodeURIComponent).join('/')
const noticesPath = '/api/fulfillment/orders/warehouse-notices'
const assignmentsPath = '/api/fulfillment/orders/warehouse-assignments'

export const getWarehouseDirectory = () => request({ url: '/api/warehouse/directory', method: 'get' })
export const getWarehouseAssignmentOptions = () => request({ url: assignmentsPath, method: 'get' })
export const assignFulfillmentWarehouse = (order, warehouse) => request({
  url: assignmentsPath + '/' + [order.platform, order.shopId, order.orderId].map(encodeURIComponent).join('/'),
  method: 'post', data: { warehouse }
})
export const saveWarehouseDirectoryEntry = data => request({ url: '/api/warehouse/directory', method: 'put', data })

export const getWarehouseStock = (params, scope) => warehouseRequest({ url: stockPath, method: 'get', params }, scope)
export const createWarehouseStock = (data, scope) => warehouseRequest({ url: stockPath, method: 'post', data }, scope)
export const importWarehouseStock = (data, scope) => warehouseRequest({ url: `${stockPath}/import`, method: 'post', data, timeout: 30000 }, scope)
export const getWarehouseMovements = (params, scope) => warehouseRequest({ url: movementsPath, method: 'get', params }, scope)
export const moveWarehouseStock = (data, scope) => warehouseRequest({ url: movementsPath, method: 'post', data }, scope)
export const getWarehouseLocations = (warehouse, scope) => warehouseRequest({ url: '/api/warehouse/locations', method: 'get', params: { warehouse } }, scope)
export const saveWarehouseLocation = (data, scope) => warehouseRequest({ url: '/api/warehouse/locations', method: 'post', data }, scope)
export const transferWarehouseStock = (data, scope) => warehouseRequest({ url: '/api/warehouse/locations/transfer', method: 'post', data }, scope)
export const getWarehouseLabel = (id, scope) => warehouseRequest({ url: `/api/warehouse/labels/${encodeURIComponent(id)}`, method: 'get' }, scope)
export const createWarehouseLabel = (data, scope) => warehouseRequest({ url: '/api/warehouse/labels', method: 'post', data }, scope)
export const getOrderTracking = order => request({ url: `${orderPath(order)}/tracking`, method: 'get' })
export const getOrderTrackingEvents = (order, trackingNumber, source) => request({ url: `${orderPath(order)}/tracking/events`,
  method: 'get', params: { trackingNumber, source }, timeout: 20000, silentError: true })
export const getOrderNotice = order => request({ url: `${orderPath(order)}/warehouse-notice`, method: 'get' })
export const saveOrderNotice = (order, data) => request({ url: `${orderPath(order)}/warehouse-notice`, method: 'put', data })
export const receiveOrderNotice = (order, data) => request({ url: `${orderPath(order)}/warehouse-notice/receive`, method: 'post', data })
export const getOrderNoticeParcels = order => request({ url: `${orderPath(order)}/warehouse-notice/parcels`, method: 'get' })
export const updateOrderNoticeParcel = (order, data) => request({ url: `${orderPath(order)}/warehouse-notice/parcels`, method: 'put', data })
export const batchOrderNotices = (data, commit) => request({
  url: `${noticesPath}/${commit ? 'commit' : 'preview'}`, method: 'post', data, timeout: 60000
})
export const getWarehouseNoticeTemplate = () => request({ url: `${noticesPath}/template`, method: 'get', responseType: 'blob', rawResponse: true })
export const commitWarehouseNoticeFile = data => request({ url: `${noticesPath}/commit-file`, method: 'post', data, timeout: 60000 })
export function previewWarehouseNoticeFile(file) {
  const data = new FormData()
  data.append('file', file)
  return request({ url: `${noticesPath}/preview-file`, method: 'post', data, timeout: 60000 })
}
export const saveOrderTracking = (order, data) => request({ url: `${orderPath(order)}/tracking`, method: 'put', data })
export const getOrderInventory = (order, warehouseName) => request({ url: `${orderPath(order)}/inventory`, method: 'get', params: { warehouseName } })
export const saveOrderStockMatch = (order, data) => request({ url: `${orderPath(order)}/inventory/match`, method: 'put', data })
export const getOrderStockOptions = (order, warehouseName, search) =>
  request({ url: `${orderPath(order)}/inventory/catalog`, method: 'get', params: { warehouseName, search } })
export const returnOrderStock = (order, data) => request({ url: `${orderPath(order)}/inventory/return`, method: 'post', data })
export const reserveOrderStock = (order, warehouse) => request({ url: `${orderPath(order)}/inventory/reservation`, method: 'put', data: { warehouse } })
export const releaseOrderStock = (order, scope) => scope
  ? warehouseRequest({ url: '/api/warehouse/reservations/' + [order.platform, order.shopId, order.orderId].map(encodeURIComponent).join('/'), method: 'delete' }, scope)
  : request({ url: `${orderPath(order)}/inventory/reservation`, method: 'delete' })
export const getStockReservations = (params, scope) => warehouseRequest({ url: '/api/warehouse/reservations', method: 'get', params }, scope)

const inboundPath = '/api/warehouse/inbound'
const purchasesPath = '/api/warehouse/purchases'
export const getWarehousePurchases = params => request({ url: purchasesPath, method: 'get', params })
export const createWarehousePurchase = data => request({ url: purchasesPath, method: 'post', data })
export const getWarehousePurchase = id => request({ url: `${purchasesPath}/${encodeURIComponent(id)}`, method: 'get' })
export const getWarehouseSuppliers = () => request({ url: `${purchasesPath}/suppliers`, method: 'get' })
export const getInbound = (params, scope) => warehouseRequest({ url: inboundPath, method: 'get', params }, scope)
export const createInbound = data => request({ url: inboundPath, method: 'post', data })
export const getInboundCatalog = (warehouse, search) => request({ url: inboundPath + '/catalog', method: 'get', params: { warehouse, search }, silentError: true })
export const getReceivingWarehouses = () => request({ url: inboundPath + '/warehouses', method: 'get' })
export const inboundPhotoUrl = (id, sku, scope) => warehouseMedia(`${inboundPath}/${encodeURIComponent(id)}/photo?sku=${encodeURIComponent(sku)}`, scope)
export const getInboundDetail = (id, scope) => warehouseRequest({ url: `${inboundPath}/${encodeURIComponent(id)}`, method: 'get' }, scope)
export const getInboundTrackingEvents = (id, scope) => warehouseRequest({ url: `${inboundPath}/${encodeURIComponent(id)}/tracking/events`,
  method: 'get', timeout: 20000, silentError: true }, scope)
export const reviewInbound = (id, data, scope) => warehouseRequest({ url: `${inboundPath}/${encodeURIComponent(id)}/review`, method: 'post', data }, scope)
export const signInbound = (id, scope) => warehouseRequest({ url: `${inboundPath}/${encodeURIComponent(id)}/arrive`, method: 'post' }, scope)
export const receiveInbound = (id, data, scope) => warehouseRequest({ url: `${inboundPath}/${encodeURIComponent(id)}/receive`, method: 'post', data, timeout: 30000 }, scope)

export function warehouseOperationId() {
  const bytes = window.crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}
