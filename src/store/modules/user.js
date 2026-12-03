
import * as mUtils from '@/utils/mUtils'
import { logout ,getUserInfo } from '@/api/user'  // 导入用户信息相关接口
import { getToken, setToken, removeToken } from '@/utils/auth'
import { DEFAULT_ACCENT, normalizeAccent, readAccent, saveAccent } from '@/utils/workspaceAppearance'


const user  = {
  state : {
    name:'',
    avatar:'',
    token: getToken('Token'),
    roles: [],
    features: [],
    permissions: [],
    workspaceScope: '',
    warehouseBrand: null,
    workspaceAccent: DEFAULT_ACCENT,
    workspaceTodoCount: null,
    browserHeaderTitle: mUtils.getStore('browserHeaderTitle') || '小爱Admin'
  },
  getters : {
    token: state => state.token,
    roles: state => state.roles,
    features: state => state.features,
    hasFeature: state => feature => state.features.includes('*') || state.features.includes(feature),
    hasPermission: state => permission => state.permissions.includes(permission),
    avatar: state => state.avatar,
    name: state => state.name,
    workspaceScope: state => state.workspaceScope,
    warehouseBrand: state => state.warehouseBrand,
    workspaceAccent: state => state.workspaceAccent,
    workspaceTodoCount: state => state.workspaceTodoCount,
    browserHeaderTitle: state => state.browserHeaderTitle,
  },
  mutations: {
    SET_FEATURES: (state, features) => {
      state.features = Array.isArray(features) ? features : []
    },
    SET_PERMISSIONS: (state, permissions) => {
      state.permissions = Array.isArray(permissions) ? permissions : []
    },
    SET_ROLES: (state, roles) => {
        state.roles = roles
    },
    SET_BROWSERHEADERTITLE: (state, action) => {
        state.browserHeaderTitle = action.browserHeaderTitle
    },
    SET_TOKEN: (state, token) => { state.token = token },
    SET_NAME: (state, name) => {
      state.name = name
    },
    SET_WORKSPACE_SCOPE: (state, user) => {
      state.workspaceScope = user && user.tenantId && user.code ? JSON.stringify([user.tenantId, user.code]) : ''
      state.workspaceAccent = readAccent(state.workspaceScope)
      state.workspaceTodoCount = null
      state.warehouseBrand = user ? user.warehouseBrand || null : null
    },
    SET_WAREHOUSE_BRAND: (state, brand) => { state.warehouseBrand = brand },
    SET_WORKSPACE_ACCENT: (state, value) => {
      state.workspaceAccent = normalizeAccent(value) || DEFAULT_ACCENT
    },
    SET_WORKSPACE_TODO_COUNT: (state, count) => { state.workspaceTodoCount = count },
    SET_AVATAR: (state, avatar) => {
      state.avatar = avatar
    }
  },
  actions:{
      setWorkspaceAccent({ state, commit }, accent) {
        commit('SET_WORKSPACE_ACCENT', accent)
        saveAccent(state.workspaceScope, state.workspaceAccent)
      },
      async LogOut({ commit }) {
        try {
          await logout()
        } catch (error) {
          if (error.status !== 401) throw error
        }
        removeToken('Token')
        removeToken('Name')
        commit('SET_TOKEN', null)
        commit('SET_ROLES', [])
        commit('SET_FEATURES', [])
        commit('SET_PERMISSIONS', [])
        commit('SET_NAME', '')
        commit('SET_AVATAR', '')
        commit('SET_WORKSPACE_SCOPE', null)
      },
      // 动态修改权限;本实例中,role和token是相同的;
      ChangeRoles({ commit }, role) {
        return new Promise(resolve => {
          const token = role;
          setToken("Token",token)
          commit("SET_TOKEN",token)
          getUserInfo({"token":token}).then(res => {
            let data = res.data.userList;
            commit('SET_ROLES', data.roles)
            commit('SET_FEATURES', data.features)
            commit('SET_PERMISSIONS', data.permissions)
            commit('SET_NAME', data.name)
            commit('SET_WORKSPACE_SCOPE', data)
            commit('SET_AVATAR', data.avatar)
            resolve()
          })
        })
      },
      
  }
}

export default user;

/**
 * 1、用户退出,需要调取后台接口吗？后台具体的业务逻辑是什么？
 * 
 * 
 */
