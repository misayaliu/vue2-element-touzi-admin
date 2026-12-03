import request from '@/utils/plataxios'

export function getProfitDashboard(data) {
  return request({
    url: '/settle/profit/dashboard',
    method: 'post',
    data,
    timeout: 30000
  })
}

export function getProfitPage(data) {
  return request({
    url: '/settle/profit/page',
    method: 'post',
    data,
    timeout: 30000
  })
}

export function syncTiktokProfitFinance(data) {
  return request({
    url: '/settle/profit/tiktok/sync',
    method: 'post',
    data,
    timeout: 60000
  })
}
