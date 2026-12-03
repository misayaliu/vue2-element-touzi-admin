import request from '@/utils/axios'

export function getChatConversations(params, silent = false) {
  return request({ url: '/api/chat/conversations', method: 'get', params, silentError: silent })
}

export function searchChatContacts(mode, keyword, silent = true) {
  return request({
    url: '/api/chat/contacts/search',
    method: 'get',
    params: { mode, keyword },
    silentError: silent
  })
}

export function openChatContact(data) {
  return request({
    url: '/api/chat/contacts/open',
    method: 'post',
    data,
    timeout: 60000
  })
}

export function getChatUnreadCount(params = {}, silent = true) {
  return request({
    url: '/api/chat/conversations/unread-count',
    method: 'get',
    params,
    silentError: silent
  })
}

export function getChatMessages(id, limit = 80, silent = false) {
  return request({ url: `/api/chat/conversations/${id}/messages`, method: 'get', params: { limit }, silentError: silent })
}

export function getChatCustomerOrders(id, limit = 20) {
  return request({ url: `/api/chat/conversations/${id}/orders`, method: 'get', params: { limit } })
}

export function getChatOrderTracking(id, orderSn) {
  return request({
    url: `/api/chat/conversations/${id}/orders/${encodeURIComponent(orderSn)}/tracking`,
    method: 'get',
    timeout: 30000
  })
}

export function markChatConversation(id) {
  return request({ url: `/api/chat/conversations/${id}/mark`, method: 'put' })
}

export function unmarkChatConversation(id) {
  return request({ url: `/api/chat/conversations/${id}/mark`, method: 'delete' })
}

export function getChatReshipMark(id) {
  return request({ url: `/api/chat/conversations/${id}/reship-mark`, method: 'get', silentError: true })
}

export function saveChatReshipMark(id, reason) {
  return request({ url: `/api/chat/conversations/${id}/reship-mark`, method: 'put', data: { reason } })
}

export function removeChatReshipMark(id) {
  return request({ url: `/api/chat/conversations/${id}/reship-mark`, method: 'delete' })
}

export function syncChat(platform, accountKey) {
  return request({
    url: '/api/chat/sync',
    method: 'post',
    params: { platform, accountKey: accountKey || undefined },
    timeout: 120000
  })
}

export function sendChatMessage(id, content, quotedMessageId) {
  return request({
    url: `/api/chat/conversations/${id}/messages`,
    method: 'post',
    data: { content, quotedMessageId: quotedMessageId || undefined }
  })
}

export function getChatStickers(id) {
  return request({ url: `/api/chat/conversations/${id}/stickers`, method: 'get', silentError: true })
}

export function sendChatSticker(id, sticker) {
  return request({
    url: `/api/chat/conversations/${id}/stickers`,
    method: 'post',
    data: { stickerId: sticker.stickerId, stickerPackageId: sticker.stickerPackageId }
  })
}

export function sendChatImage(id, file, quotedMessageId) {
  const data = new FormData()
  data.append('file', file)
  return request({
    url: `/api/chat/conversations/${id}/images`,
    method: 'post',
    data,
    params: { quotedMessageId: quotedMessageId || undefined },
    timeout: 120000
  })
}

export function sendChatVideo(id, file, quotedMessageId) {
  const data = new FormData()
  data.append('file', file)
  return request({
    url: `/api/chat/conversations/${id}/videos`,
    method: 'post',
    data,
    params: { quotedMessageId: quotedMessageId || undefined },
    timeout: 300000
  })
}

export function getChatVideoLibrary(keyword = '') {
  return request({ url: '/api/chat/videos', method: 'get', params: { keyword: keyword || undefined } })
}

export function uploadChatVideoAsset(file, name = '', onProgress) {
  const data = new FormData()
  data.append('file', file)
  if (name) data.append('name', name)
  return request({
    url: '/api/chat/videos',
    method: 'post',
    data,
    timeout: 300000,
    onUploadProgress: event => {
      if (!onProgress || !event.total) return
      onProgress(Math.min(100, Math.round(event.loaded * 100 / event.total)))
    }
  })
}

export function renameChatVideoAsset(id, name) {
  return request({ url: `/api/chat/videos/${id}`, method: 'put', data: { name } })
}

export function deleteChatVideoAsset(id) {
  return request({ url: `/api/chat/videos/${id}`, method: 'delete' })
}

export function sendChatVideoAsset(conversationId, videoId, quotedMessageId) {
  return request({
    url: `/api/chat/conversations/${conversationId}/video-library/${videoId}`,
    method: 'post',
    params: { quotedMessageId: quotedMessageId || undefined },
    timeout: 300000
  })
}

export function getChatProducts(id, keyword = '') {
  return request({
    url: `/api/chat/conversations/${id}/products`,
    method: 'get',
    params: { keyword: keyword || undefined, limit: 20 }
  })
}

export function getChatProductDetail(id, itemId) {
  return request({ url: `/api/chat/conversations/${id}/products/${encodeURIComponent(itemId)}`, method: 'get', timeout: 30000 })
}

export function sendChatProduct(id, product) {
  return request({
    url: `/api/chat/conversations/${id}/products`,
    method: 'post',
    data: { itemId: product.itemId }
  })
}

export function syncChatProducts(id) {
  return request({
    url: `/api/chat/conversations/${id}/products/sync`,
    method: 'post',
    timeout: 300000
  })
}

export function getChatVouchers(id) {
  return request({ url: `/api/chat/conversations/${id}/vouchers`, method: 'get', silentError: true })
}

export function getChatVoucherContext(id) {
  return request({ url: `/api/chat/conversations/${id}/voucher-context`, method: 'get' })
}

export function saveChatVoucher(id, data) {
  return request({ url: `/api/chat/conversations/${id}/vouchers`, method: 'post', data })
}

export function sendChatVoucher(id, voucher) {
  return request({
    url: `/api/chat/conversations/${id}/vouchers/send`,
    method: 'post',
    data: { voucherId: voucher.voucherId, voucherCode: voucher.voucherCode }
  })
}

export function translateChatReply(id, text, targetLanguage) {
  return request({
    url: `/api/chat/conversations/${id}/translate`,
    method: 'post',
    data: { text, targetLanguage },
    timeout: 150000
  })
}

export function getModelProviders() {
  return request({ url: '/api/chat/providers', method: 'get' })
}

export function getModelProtocols() {
  return request({ url: '/api/chat/model-protocols', method: 'get' })
}

export function createModelProvider(data) {
  return request({ url: '/api/chat/providers', method: 'post', data })
}

export function updateModelProvider(id, data) {
  return request({ url: `/api/chat/providers/${id}`, method: 'put', data })
}

export function getAgentConfig(platform = 'SHOPEE', accountKey = '0') {
  return request({ url: '/api/chat/agent-config', method: 'get', params: { platform, accountKey } })
}

export function saveAgentConfig(platform, accountKey, data) {
  return request({ url: `/api/chat/agent-config/${platform}/${encodeURIComponent(accountKey)}`, method: 'put', data })
}

export function getSuggestions(conversationId, silent = false) {
  return request({ url: `/api/chat/conversations/${conversationId}/suggestions`, method: 'get', silentError: silent })
}

export function generateSuggestion(conversationId, triggerMessageId) {
  return request({
    url: `/api/chat/conversations/${conversationId}/suggestions`,
    method: 'post',
    data: { triggerMessageId },
    timeout: 150000
  })
}

export function approveSuggestion(id, content, send) {
  return request({ url: `/api/chat/suggestions/${id}/approve`, method: 'put', data: { content, send } })
}

export function rejectSuggestion(id) {
  return request({ url: `/api/chat/suggestions/${id}/reject`, method: 'put' })
}

export function addSuggestionFeedback(id, data) {
  return request({ url: `/api/chat/suggestions/${id}/feedback`, method: 'post', data })
}

export function getChatPlatforms() {
  return request({ url: '/api/chat/platforms', method: 'get' })
}

export function getChatPlatformAccounts(platform) {
  return request({ url: `/api/chat/platforms/${platform}/accounts`, method: 'get', timeout: 30000 })
}

export function getChatKnowledge(params) {
  return request({ url: '/api/chat/knowledge', method: 'get', params })
}

export function createChatKnowledge(data) {
  return request({ url: '/api/chat/knowledge', method: 'post', data })
}

export function updateChatKnowledge(id, data) {
  return request({ url: `/api/chat/knowledge/${id}`, method: 'put', data })
}

export function deleteChatKnowledge(id) {
  return request({ url: `/api/chat/knowledge/${id}`, method: 'delete' })
}

export function getHumanReplyMemories(params) {
  return request({ url: '/api/chat/human-reply-memories', method: 'get', params })
}

export function extractHumanReplyMemories(params) {
  return request({
    url: '/api/chat/human-reply-memories/extract',
    method: 'post',
    params,
    timeout: 120000
  })
}

export function approveHumanReplyMemory(id, data) {
  return request({ url: `/api/chat/human-reply-memories/${id}/approve`, method: 'put', data })
}

export function rejectHumanReplyMemory(id) {
  return request({ url: `/api/chat/human-reply-memories/${id}/reject`, method: 'put' })
}

export function getChatReplyStats(params) {
  return request({ url: '/api/chat/reply-stats', method: 'get', params })
}

export function getChatCustomerProfile(conversationId) {
  return request({ url: `/api/chat/conversations/${conversationId}/customer-profile`, method: 'get' })
}

export function addChatCustomerNote(conversationId, scope, content) {
  return request({
    url: `/api/chat/conversations/${conversationId}/customer-notes`,
    method: 'post',
    data: { scope, content }
  })
}

export function deleteChatCustomerNote(id) {
  return request({ url: `/api/chat/customer-notes/${id}`, method: 'delete' })
}
