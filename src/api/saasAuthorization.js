import request from '@/utils/axios'
import { adminCsrfHeaders } from '@/api/tenantAccounts'

export function getSaasLicenseAdminState() {
  return request({ url: '/api/saas/license/admin', method: 'get' })
}

export function getSaasLicenses() {
  return request({ url: '/api/saas/licenses', method: 'get' })
}

export function getSaasPlans() {
  return request({ url: '/api/saas/plans', method: 'get' })
}

export async function saveSaasPlan(data) {
  return request({ url: '/api/saas/plans', method: 'post', data, headers: await adminCsrfHeaders() })
}

export async function updateTenantLicense(tenantId, data) {
  return request({ url: `/api/saas/licenses/${tenantId}`, method: 'put', data, headers: await adminCsrfHeaders() })
}

export function getTenantLicenseAudit(tenantId) {
  return request({ url: `/api/saas/licenses/${tenantId}/audit`, method: 'get' })
}

export function getSaasAuthorizationAudit() {
  return request({ url: '/api/saas/audit', method: 'get' })
}

export function getTenantModuleAccess(tenantId) {
  return request({ url: `/api/saas/licenses/${tenantId}/modules`, method: 'get' })
}

export async function saveTenantModuleAccess(tenantId, data) {
  return request({ url: `/api/saas/licenses/${tenantId}/modules`, method: 'put', data, headers: await adminCsrfHeaders() })
}
