import request from '@/utils/axios'

const base = tenant => `/api/saas/commission/${encodeURIComponent(tenant)}`
const entry = (tenant, row) => `${base(tenant)}/entries/${row.platform}/${encodeURIComponent(row.shopId)}/${encodeURIComponent(row.orderId)}`
export const commissionRules = tenant => request({ url: `${base(tenant)}/rules` })
export const saveCommissionRule = (tenant, platform, data) => request({ url: `${base(tenant)}/rules/${platform}`, method: 'put', data })
export const previewCommission = (tenant, params) => request({ url: `${base(tenant)}/preview`, params })
export const bookCommission = (tenant, data) => request({ url: `${base(tenant)}/entries`, method: 'post', data })
export const commissionEntries = (tenant, page) => request({ url: `${base(tenant)}/entries`, params: { page } })
export const commissionTotals = tenant => request({ url: `${base(tenant)}/totals` })
export const voidCommission = (tenant, row, reason) => request({
  url: `${entry(tenant, row)}/void`,
  method: 'post', data: { reason }
})
export const commissionReceipts = (tenant, row, page) => request({ url: `${entry(tenant, row)}/receipts`, params: { page } })
export const recordCommissionReceipt = (tenant, row, data) => request({ url: `${entry(tenant, row)}/receipts`, method: 'post', data })
export const recordCommissionReceiptBatch = (tenant, data) => request({ url: `${base(tenant)}/receipt-batches`, method: 'post', data })
export const reverseCommissionReceipt = (tenant, row, id, reason) => request({
  url: `${entry(tenant, row)}/receipts/${encodeURIComponent(id)}/reverse`, method: 'post', data: { reason }
})
