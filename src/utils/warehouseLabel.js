export const warehouseInventoryPath = '/infoManage/INVENTORY/warehouseInventory'
export const warehouseStockroomPath = '/infoManage/warehouse-stockroom'

export function warehouseLabelId(value) {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value) ? value.toLowerCase() : ''
}

export function warehouseLabelFromPath(path, value) {
  return [warehouseInventoryPath.toLowerCase(), warehouseStockroomPath].includes(path.toLowerCase()) ? warehouseLabelId(value) : ''
}

export function warehouseLabelRoute(label, query) {
  const client = String(query.warehouseClient || query.client || '')
  const site = String(query.warehouseSite || query.site || '')
  return /^\d+$/.test(client) && /^\d+$/.test(site) ?
    { path: warehouseStockroomPath, query: { label, client, site } } : { path: warehouseInventoryPath, query: { label } }
}

export function scannedWarehouseLabel(value) {
  if (!/^https?:\/\//i.test(value)) return ''
  try {
    const url = new URL(value)
    return warehouseLabelFromPath(url.pathname, url.searchParams.get('label'))
  } catch (_) { return '' }
}
