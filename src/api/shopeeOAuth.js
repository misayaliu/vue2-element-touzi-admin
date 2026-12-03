import request from '@/utils/axios'

export const getShopeeAuthorizationWorkspace = () => request({ url: '/api/shopee/oauth/workspace', method: 'get' })
