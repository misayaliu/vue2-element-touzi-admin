import request from '@/utils/axios'
import platformRequest from '@/utils/plataxios'

export function getSalesTableList(params) {
  return request({
    url: '/sales/get',
    method: 'get',
    params: params
  })
}

export function getSalesStatistics(data) {
  return platformRequest({
    url: '/sales/statistics',
    method: 'post',
    data,
    timeout: 15000
  })
}

export function getSalesModelDetails(data) {
  return platformRequest({
    url: '/sales/statistics/model-details',
    method: 'post',
    data,
    timeout: 15000
  })
}
