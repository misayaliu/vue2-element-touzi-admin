import request from '@/utils/axios'
import { adminCsrfHeaders } from '@/api/tenantAccounts'
import { appUrl } from '@/utils/env'

const root = '/api/warehouse-network'
const link = id => `/partnerships/${encodeURIComponent(id)}`
const job = (id, order) => link(id) + '/jobs/' + [order.platform, order.shopId, order.orderId].map(encodeURIComponent).join('/')
const get = (path, params, config) => request({ url: root + path, method: 'get', params, ...config })
const mutate = async (method, path, data, params) => request({ url: root + path, method, data, params, headers: await adminCsrfHeaders() })

export const listWarehouseAds = params => get('/catalog', params)
export const getWarehouseAd = id => get(`/catalog/${encodeURIComponent(id)}`)
export const getWarehousePromotion = () => get('/promotion')
export const saveWarehousePromotion = data => mutate('put', '/promotion', data)
export const saveWarehouseLogo = imageData => mutate('put', '/promotion/logo', { imageData })
export const removeWarehouseLogo = () => mutate('delete', '/promotion/logo')
export const warehouseLogoUrl = (org, version) => (appUrl || '').replace(/\/$/, '') + root +
  (org == null ? '/promotion/logo' : `/catalog/${encodeURIComponent(org)}/logo`) + '?v=' + encodeURIComponent(version)
export const listWarehouseSites = () => get('/sites')
export const createWarehouseSite = data => mutate('post', '/sites', data)
export const updateWarehouseSiteCity = (id, city) => mutate('put', `/sites/${encodeURIComponent(id)}/city`, { city })
export const listWarehousePartnerships = () => get('/partnerships')
export const listDefaultWarehouseRoutes = () => get('/default-routes')
export const listDefaultWarehouseShops = platform => get('/default-routes/shops', { platform })
export const saveDefaultWarehouseRoute = data => mutate('put', '/default-routes', data)
export const removeDefaultWarehouseRoute = data => mutate('delete', '/default-routes', undefined, data)
export const requestWarehousePartnership = id => mutate('post', `/catalog/${encodeURIComponent(id)}/request`)
export const decideWarehousePartnership = (id, accepted) => mutate('put', link(id) + '/decision', { accepted })
export const closeWarehousePartnership = id => mutate('post', link(id) + '/close')
export const getWarehouseDaily = day => get('/daily', { day })
export const getPartnerJobs = (id, params) => get(link(id) + '/jobs', params)
export const scanWarehouseOrder = code => get('/jobs/scan', { code }, { timeout: 15000 })
export const getPartnerJob = (id, siteId, order) => get(job(id, order), { siteId })
export const advancePartnerJob = (id, siteId, order, data) => mutate('post', job(id, order), data, { siteId })
export const savePartnerWaybill = (id, siteId, order, data) => mutate('put', job(id, order) + '/tracking', data, { siteId })
export const getPartnerSkuLabel = (id, siteId, label) => get(link(id) + '/sku-labels/' + encodeURIComponent(label), { siteId })
export const getPartnerLabelPdf = (id, siteId, order) => request({
  url: root + job(id, order) + '/label', method: 'get', params: { siteId }, responseType: 'blob', rawResponse: true
})

const photo = (path, params) => request({
  url: root + path, params, method: 'get', responseType: 'blob', rawResponse: true
}).then(response => response.data)

export const getWarehousePerformance = params => get('/performance', params, { timeout: 20000 })
export const getWarehouseStockAge = params => get('/stock-age', params, { timeout: 20000 })
export const getWarehouseCollections = linkId => get('/recharge/collection/channels', { linkId })
export const getWarehouseCollectionImage = (linkId, channel) => photo('/recharge/collection/image', { linkId, channel })
export const saveWarehouseCollection = (channel, data) => mutate('put', '/recharge/collection', data, { channel })
export const removeWarehouseCollection = channel => mutate('delete', '/recharge/collection', undefined, { channel })
export const getWarehouseRechargeTotals = linkId => get('/recharge/totals', { linkId })
export const getWarehousePointsRule = () => get('/settings/points', undefined, { silentError: true })
export const saveWarehousePointsRule = data => mutate('put', '/settings/points', data)
export const getWarehousePointsDebits = params => get('/recharge/debits', params, { silentError: true })
export const getWarehousePointsActivity = params => get('/recharge/analysis', params)
export const getWarehouseRechargeRecords = params => get('/recharge/records', params)
export const submitWarehouseRecharge = (id, data) => mutate('post', link(id) + '/recharge', data)
export const reviewWarehouseRecharge = (id, data) => mutate('put', '/recharge/records/' + encodeURIComponent(id) + '/review', data)
export const getWarehouseRechargeProof = (id, linkId) => photo('/recharge/records/' + encodeURIComponent(id) + '/proof', { linkId })
