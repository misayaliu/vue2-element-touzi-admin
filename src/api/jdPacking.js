import request from '@/utils/plataxios'

export function getMyPackingQueue() {
  return request({
    url: '/jd/packing-queue',
    method: 'get',
    timeout: 30000
  })
}

export function submitJdTracking(data) {
  return request({
    url: '/jd/packing-queue/tracking',
    method: 'post',
    contentType: 'application/json',
    data,
    timeout: 30000
  })
}

export function recognizePackingScreenshot(file) {
  const data = new FormData()
  data.append('file', file)
  return request({
    url: '/jd/packing-queue/ocr',
    method: 'post',
    data,
    timeout: 60000
  })
}

export function shipJdPackingOrder(data) {
  return request({
    url: '/jd/packing-queue/ship',
    method: 'post',
    contentType: 'application/json',
    data,
    timeout: 60000
  })
}
