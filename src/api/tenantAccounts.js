import request from '@/utils/axios'

export const getTenantMembers = tenantId => request({ url: '/api/tenant/members', method: 'get', params: { tenantId } })

export async function adminCsrfHeaders() {
  const { data: csrf } = await request({ url: '/api/tenant/account-csrf', method: 'get' })
  return { [csrf.headerName]: csrf.token }
}

async function change(method, url, data, tenantId) {
  return request({ url, method, data, params: { tenantId }, headers: await adminCsrfHeaders() })
}

export const provisionTenant = data => change('post', '/api/tenant/provision', data)
export const createTenantMember = (tenantId, data) => change('post', '/api/tenant/members', data, tenantId)
export const updateTenantMember = (tenantId, id, data) => change('put', `/api/tenant/members/${id}`, data, tenantId)
export const resetTenantMember = (tenantId, id, password) => change('put', `/api/tenant/members/${id}/password`, { password }, tenantId)
export const saveTenantRole = (tenantId, id, data) => id
  ? change('put', `/api/tenant/roles/${id}`, data, tenantId)
  : change('post', '/api/tenant/roles', data, tenantId)
