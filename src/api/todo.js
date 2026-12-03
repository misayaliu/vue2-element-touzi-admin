import request from '@/utils/axios'

export function getTodoStaffOptions() {
  return request({
    url: '/staff/options',
    method: 'post'
  })
}

export function getTodoList(params) {
  return request({
    url: '/api/todos',
    method: 'get',
    params
  })
}

export function getTodoStats() {
  return request({
    url: '/api/todos/stats',
    method: 'get'
  })
}

export function getMyTodoPendingCount(userCode) {
  return request({
    url: '/api/todos/my-pending-count',
    method: 'get',
    params: { userCode },
    silentError: true
  })
}

export function createTodo(data) {
  return request({
    url: '/api/todos',
    method: 'post',
    data
  })
}

export function updateTodo(id, data) {
  return request({
    url: `/api/todos/${id}`,
    method: 'put',
    data
  })
}

export function updateTodoStatus(id, status) {
  return request({
    url: `/api/todos/${id}/status`,
    method: 'put',
    data: { status }
  })
}

export function deleteTodo(id) {
  return request({
    url: `/api/todos/${id}`,
    method: 'delete'
  })
}

export function syncShopeeRefundTodos(dryRun = false) {
  return request({
    url: '/api/todos/shopee-refunds/sync',
    method: 'post',
    params: { dryRun },
    timeout: 60000
  })
}

export function syncStockMappingTodos(dryRun = false) {
  return request({
    url: '/api/todos/stock-mappings/sync',
    method: 'post',
    params: { dryRun },
    timeout: 120000
  })
}

export function reviewStockMappingTodo(taskId, approved) {
  return request({
    url: `/api/todos/stock-mappings/${taskId}/${approved ? 'approve' : 'reject'}`,
    method: 'post'
  })
}

export function getTodoCollaboration(id) {
  return request({
    url: `/api/todos/${id}/collaboration`,
    method: 'get'
  })
}

export function toggleTodoFollow(id, userCode) {
  return request({
    url: `/api/todos/${id}/follow`,
    method: 'put',
    params: { userCode },
    silentError: true
  })
}

export function addTodoComment(id, content) {
  return request({
    url: `/api/todos/${id}/comments`,
    method: 'post',
    data: { content }
  })
}

export function uploadTodoAttachment(id, file) {
  const data = new FormData()
  data.append('file', file)
  return request({
    url: `/api/todos/${id}/attachments`,
    method: 'post',
    data,
    timeout: 30000
  })
}

export function downloadTodoAttachment(id, attachmentId, inline = false) {
  return request({
    url: `/api/todos/${id}/attachments/${attachmentId}`,
    method: 'get',
    params: inline ? { inline: true } : undefined,
    responseType: 'blob',
    rawResponse: true,
    silentError: true,
    timeout: 30000
  })
}

export function deleteTodoAttachment(id, attachmentId) {
  return request({
    url: `/api/todos/${id}/attachments/${attachmentId}`,
    method: 'delete'
  })
}
