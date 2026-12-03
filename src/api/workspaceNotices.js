import request from '@/utils/axios'
import { adminCsrfHeaders } from '@/api/tenantAccounts'
import { appUrl } from '@/utils/env'

const adminPath = '/api/saas/workspace-notices'
const warehousePath = '/api/warehouse-network/announcements'
const directoryPath = warehouse => warehouse ? warehousePath : adminPath
const announcementPath = '/api/workspace/announcements'
const websiteAdsPath = '/api/public/website/ads'
const baseUrl = (appUrl || '').replace(/\/$/, '')
export const getWebsiteAds = () => request({ url: websiteAdsPath, method: 'get', silentError: true, skipSessionRedirect: true })
export const noticeImageUrl = (id, revision, placement = 'WORKSPACE') => {
  const path = { WEBSITE: websiteAdsPath, ADMIN: adminPath, WORKSPACE: '/api/workspace/notices' }[placement]
  return `${baseUrl}${path}/${id}/image?v=${revision}`
}
export const getWorkspaceNotices = () => request({ url: '/api/workspace/notices', method: 'get', silentError: true })
export const getAnnouncements = (page, unreadOnly, source) => request({
  url: announcementPath, method: 'get', params: { page, unreadOnly, source }, silentError: true
})
export const getAnnouncement = id => request({ url: `${announcementPath}/${id}`, method: 'get', silentError: true })
export const getAnnouncementUnreadCount = () => request({
  url: announcementPath + '/unread-count', method: 'get', silentError: true
})
export const markAnnouncementRead = async (id, revision) => request({
  url: `${announcementPath}/${id}/read`, method: 'put', params: { revision }, headers: await adminCsrfHeaders(), silentError: true
})
export const markAllAnnouncementsRead = async source => request({
  url: announcementPath + '/read-all', method: 'put', params: { source }, headers: await adminCsrfHeaders()
})
export const getWorkspaceNoticeDirectory = warehouse => request({ url: directoryPath(warehouse), method: 'get' })
export const saveWorkspaceNotice = async (id, data, warehouse) => request({
  url: id ? directoryPath(warehouse) + '/' + id : directoryPath(warehouse),
  method: id ? 'put' : 'post',
  data,
  timeout: 20000,
  headers: await adminCsrfHeaders()
})
