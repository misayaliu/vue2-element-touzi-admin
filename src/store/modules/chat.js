import { getChatUnreadCount } from '@/api/chat'

const chat = {
  state: {
    unreadCount: 0,
    loadingUnreadCount: false
  },
  getters: {
    chatUnreadCount: state => state.unreadCount
  },
  mutations: {
    SET_CHAT_UNREAD_COUNT(state, count) {
      const value = Number(count)
      state.unreadCount = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
    },
    SET_CHAT_UNREAD_LOADING(state, loading) {
      state.loadingUnreadCount = loading
    }
  },
  actions: {
    async refreshChatUnread({ state, commit }) {
      if (state.loadingUnreadCount) return state.unreadCount
      commit('SET_CHAT_UNREAD_LOADING', true)
      try {
        const response = await getChatUnreadCount({}, true)
        commit('SET_CHAT_UNREAD_COUNT', response.data)
        return Number(response.data || 0)
      } catch (error) {
        // 未读数是后台增强信息；接口短暂失败时保留上次结果，等待下轮轮询。
        return state.unreadCount
      } finally {
        commit('SET_CHAT_UNREAD_LOADING', false)
      }
    }
  }
}

export default chat
