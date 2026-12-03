import request from '@/utils/axios'

export function getVehicleVersions(params) {
  return request({ url: '/api/vehicle-versions', method: 'get', params })
}

export function getVehicleVersionInitializationPreview() {
  return request({ url: '/api/vehicle-versions/initialization-preview', method: 'get' })
}

export function importReviewedVehicleVersions(candidateKeys) {
  return request({ url: '/api/vehicle-versions/review-import', method: 'post', data: candidateKeys, timeout: 30000 })
}

export function createVehicleVersion(data) {
  return request({ url: '/api/vehicle-versions', method: 'post', data })
}

export function updateVehicleVersion(id, data) {
  return request({ url: `/api/vehicle-versions/${id}`, method: 'put', data })
}

export function disableVehicleVersion(id) {
  return request({ url: `/api/vehicle-versions/${id}`, method: 'delete' })
}
