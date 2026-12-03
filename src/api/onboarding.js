import request from '@/utils/axios'
import { adminCsrfHeaders } from '@/api/tenantAccounts'

const adminUrl = '/api/saas/warehouse-applications'

async function submit(path, data) {
  const options = { silentError: true }
  const { data: csrf } = await request({ url: '/api/onboarding/csrf', method: 'get', ...options })
  return request({ url: '/api/onboarding/' + path, method: 'post', data, headers: { [csrf.headerName]: csrf.token }, ...options })
}

export const registerSeller = data => submit('sellers', data)
export const getOnboardingAvailability = () => request({
  url: '/api/onboarding/availability', method: 'get', silentError: true, skipSessionRedirect: true
})
export const applyWarehouse = data => submit('warehouses', data)
export const getWarehouseApplicationStatus = ticket => submit('warehouses/status', { ticket })
export const listWarehouseApplications = (state, page) => request({ url: adminUrl, method: 'get', params: { state, page } })
export const reviewWarehouseApplication = async (id, data) => request({
  url: adminUrl + '/' + id, method: 'put', data, headers: await adminCsrfHeaders()
})
