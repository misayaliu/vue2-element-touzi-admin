import request from '@/utils/axios'

export function getTaskRunList(params) {
  return request({
    url: '/api/task-runs',
    method: 'get',
    params,
    silentError: true
  })
}

export function getTaskRunStats() {
  return request({
    url: '/api/task-runs/stats',
    method: 'get',
    silentError: true
  })
}

export function getTaskOptions() {
  return request({
    url: '/api/task-runs/task-options',
    method: 'get',
    silentError: true
  })
}

export function getTaskHealth() {
  return request({
    url: '/api/task-runs/health',
    method: 'get',
    silentError: true
  })
}
