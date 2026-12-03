import request from '@/utils/axios'

/**
 * 客户标记管理 API
 */

/**
 * 添加客户标记
 * @param {Object} data - { customerName, remark }
 */
export function addCustomerMark(data) {
  return request({
    url: '/api/customer-mark',
    method: 'post',
    data
  })
}

/**
 * 取消客户标记
 * @param {Number} id - 标记ID
 */
export function removeCustomerMark(id) {
  return request({
    url: `/api/customer-mark/${id}`,
    method: 'delete'
  })
}

/**
 * 获取所有标记客户
 */
export function getMarkedCustomers() {
  return request({
    url: '/api/customer-mark',
    method: 'get'
  })
}

/**
 * 检查客户是否被标记
 * @param {String} customerName - 客户姓名
 */
export function checkCustomerMarked(customerName) {
  return request({
    url: '/api/customer-mark/check',
    method: 'get',
    params: { customerName }
  })
}

/**
 * 获取拦截订单列表
 * @param {Object} params - 查询参数 { customerName, startDate, endDate, page, limit }
 */
export function getBlockedOrders(params) {
  return request({
    url: '/api/blocked-orders',
    method: 'get',
    params
  })
}

/**
 * 手动发货
 * @param {String} orderNo - 订单号
 */
export function manualShipOrder(orderNo) {
  return request({
    url: `/api/blocked-orders/${orderNo}/ship`,
    method: 'post'
  })
}

/**
 * 检查订单是否被拦截
 * @param {String} orderNo - 订单号
 */
export function checkOrderBlocked(orderNo) {
  return request({
    url: '/api/blocked-orders/check',
    method: 'get',
    params: { orderNo }
  })
}

/**
 * 更新拦截原因
 * @param {String} orderNo - 订单号
 * @param {String} remark - 拦截原因
 */
export function updateBlockedOrderRemark(orderNo, remark) {
  return request({
    url: `/api/blocked-orders/${orderNo}/remark`,
    method: 'put',
    data: { remark }
  })
}
