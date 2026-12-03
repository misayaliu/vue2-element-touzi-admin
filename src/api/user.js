import request from '@/utils/axios'


export function login(params) {
  return request({
    url: '/user/login',
    method: 'post',
    data: params,
    silentError: true,
    contentType: 'application/x-www-form-urlencoded'
  })
}
export function logout() {
  return request({
    url: '/user/logout',
    method: 'post'
  })
}


export function getUserInfo(params) {
  return request({
    url: '/user/info/get',
    method: 'get',
    params
  })
}

export function updateMyAvatar(file) {
  const data = new FormData()
  data.append('file', file)
  return request({
    url: '/staff/avatar',
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

export function updateMyPassword(oldPassword, newPassword) {
  return request({ url: '/staff/password', method: 'post', data: { oldPassword, newPassword } })
}

export function getUserList(reqData) {
  return request({
    url:'/user/list/get',
    method: 'get',
    data: reqData
  })
}


