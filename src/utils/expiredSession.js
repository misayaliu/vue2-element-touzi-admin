import { removeToken } from '@/utils/auth'
import { warehouseLabelFromPath } from '@/utils/warehouseLabel'

export function redirectExpiredSession(response) {
  if (!response || response.status !== 401 || window.location.pathname === '/login') return
  removeToken('Token')
  removeToken('Name')
  const url = new URL(window.location.href)
  const label = warehouseLabelFromPath(url.pathname, url.searchParams.get('label'))
  window.location.replace(label ? `/login?warehouseLabel=${encodeURIComponent(label)}` : '/login')
}
