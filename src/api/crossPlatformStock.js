import request from '@/utils/axios'

export const getStockPools = () => request({ url: '/api/cross-platform-stock/pools', method: 'get' })
export const getStockCandidates = () => request({ url: '/api/cross-platform-stock/candidates', method: 'get' })
export const importStockCandidate = data => request({ url: '/api/cross-platform-stock/candidates/import', method: 'post', data })
export const syncProductCatalog = () => request({ url: '/api/cross-platform-stock/catalog/sync', method: 'post', timeout: 300000 })
export const saveStockPool = data => request({ url: '/api/cross-platform-stock/pools', method: 'post', data })
export const deleteStockPool = id => request({ url: `/api/cross-platform-stock/pools/${id}`, method: 'delete' })
export const saveStockBinding = data => request({ url: '/api/cross-platform-stock/bindings', method: 'post', data })
export const deleteStockBinding = id => request({ url: `/api/cross-platform-stock/bindings/${id}`, method: 'delete' })
export const adjustStockPool = (id, data) => request({ url: `/api/cross-platform-stock/pools/${id}/adjust`, method: 'post', data })
export const syncStockPool = id => request({ url: `/api/cross-platform-stock/pools/${id}/sync`, method: 'post', timeout: 60000 })
export const getStockLedger = id => request({ url: `/api/cross-platform-stock/pools/${id}/ledger`, method: 'get' })
