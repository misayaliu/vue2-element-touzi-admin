import request from '@/utils/axios'

export function getVehicleProducts(params) {
  return request({ url: '/api/vehicle-products', method: 'get', params })
}

export function createVehicleProduct(data) {
  return request({ url: '/api/vehicle-products', method: 'post', data })
}

export function updateVehicleProduct(id, data) {
  return request({ url: `/api/vehicle-products/${id}`, method: 'put', data })
}

export function updateVehicleProductStatus(id, enabled) {
  return request({ url: `/api/vehicle-products/${id}/status`, method: 'put', params: { enabled } })
}

export function getVehicleProductMappingCandidates(params) {
  return request({ url: '/api/vehicle-products/mapping-candidates', method: 'get', params })
}

export function applyVehicleProductMappingCandidates(data) {
  return request({ url: '/api/vehicle-products/mapping-candidates/apply', method: 'post', data })
}
