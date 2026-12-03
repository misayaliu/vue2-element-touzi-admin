import request from '@/utils/axios'

export function getVehicleMarketSales(params) {
  return request({ url: '/api/vehicle-market-sales', method: 'get', params })
}

export function getVehicleMarketSalesSummary(params) {
  return request({ url: '/api/vehicle-market-sales/summary', method: 'get', params })
}

export function createVehicleMarketSales(data) {
  return request({ url: '/api/vehicle-market-sales', method: 'post', data })
}

export function updateVehicleMarketSales(id, data) {
  return request({ url: `/api/vehicle-market-sales/${id}`, method: 'put', data })
}

export function disableVehicleMarketSales(id) {
  return request({ url: `/api/vehicle-market-sales/${id}`, method: 'delete' })
}

export function syncMalaysiaVehicleSales(year) {
  return request({ url: '/api/vehicle-market-sales/sync/malaysia', method: 'post', params: { year }, timeout: 180000 })
}
