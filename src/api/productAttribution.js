import platformRequest from '@/utils/plataxios'

export function getProductAttribution(data) {
  return platformRequest({ url: '/api/product-attribution/overview', method: 'post', data, timeout: 20000 })
}

export function saveProductPerformanceMetric(data) {
  return platformRequest({ url: '/api/product-attribution/metrics', method: 'post', data })
}
