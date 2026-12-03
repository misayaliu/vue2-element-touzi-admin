import request from '@/utils/axios'

// 平台管理员的系统监控快照：进程、服务器、数据库与接口错误。
export function getMonitorOverview(params) {
  return request({
    url: '/api/admin/monitor/overview',
    method: 'get',
    params,
    timeout: 20000,
    silentError: true
  })
}
