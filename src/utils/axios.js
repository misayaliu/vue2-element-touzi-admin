import axios from 'axios'
import store from '../store'
import { getToken } from '@/utils/auth'
import { appUrl } from '@/utils/env'
import { createApiError, notifyApiError } from '@/utils/apiError'
import { redirectExpiredSession } from '@/utils/expiredSession'

// 创建axios实例
let service =  axios.create({
  baseURL: appUrl, // api的base_url
  timeout: 5000 // 请求超时时间
})

// request拦截器
service.interceptors.request.use(config => {
  config.withCredentials = true;
  config.headers = config.headers || {};
  if (store.getters.token) {
    config.headers['Authorization'] = "Token " + getToken('Token'); //携带权限参数
  }
  return config
}, error => {
  return Promise.reject(error)
})

// respone拦截器
service.interceptors.response.use(
  response => {
   if (response.config.rawResponse) {
     return response
   }
   /**
    * code:200,接口正常返回;
    */
    const res = response.data

    if (res.code !== 200) {
      const apiError = createApiError(response, '请求处理失败，请稍后重试。')
      notifyApiError(apiError, response.config)
      return Promise.reject(apiError)
    } else { // res.code === 200,正常返回数据
        return response.data
    }
  },
  error => {
    if (axios.isCancel(error)) return Promise.reject(error)
    if (!error.config || !error.config.skipSessionRedirect) redirectExpiredSession(error.response)
    const apiError = createApiError(error.response, error.message)
    apiError.originalError = error
    notifyApiError(apiError, error.config)
    return Promise.reject(apiError)
  }
)

export default service
