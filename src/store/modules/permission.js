import { asyncRouterMap, constantRouterMap } from '@/router'
import { topRouterMap } from "@/router/topRouter";
import * as mutils from '@/utils/mUtils'



// 循环追加顶栏菜单
function addTopRouter(){
  asyncRouterMap.forEach( (item) => {
    if(item.children && item.children.length >= 1){
      item.children.forEach((sitem) => {
       topRouterMap.forEach((citem) => {
          if(sitem.name === citem.parentName){
              let newChildren = item.children.concat(citem.topmenulist); // arr
              item.children = newChildren;
          }
       })
      })
    }
  })
  return asyncRouterMap;
}

 // 获取到当前路由对应顶部子菜单
 function filterTopRouters(data){
    let topRouters = topRouterMap.find((item)=>{
       return item.parentName === data.name
    })
    if(!mutils.isEmpty(topRouters)){
       return topRouters.topmenulist;
    }
}

/**
 * 通过meta.role判断是否与当前用户权限匹配
 * @param roles
 * @param route
 */
function hasPermission(roles, route) {
  if (roles.includes('platform-workspace') && !route.children && !(route.meta && route.meta.platformWorkspace)) return false
  if (route.meta && route.meta.excludeRoles && route.meta.excludeRoles.some(role => roles.includes(role))) return false
  // roles为权限身份数组
  if (route.meta && route.meta.roles) {
    return roles.some(role => route.meta.roles.indexOf(role) >= 0)
  } else {
    return true
  }
}

/**
 * 递归过滤异步路由表，返回符合用户角色权限的路由表
 * @param asyncRouterMap
 * @param roles
 */
function filterAsyncRouter(routes, roles, features) {
  return routes.filter(route => hasPermission(roles, route) &&
    (!route.meta || features.includes('*') ||
      ((!route.meta.feature || features.includes(route.meta.feature)) &&
       (!route.meta.featureAny || route.meta.featureAny.some(feature => features.includes(feature))))))
    .map(route => route.children ? { ...route, children: filterAsyncRouter(route.children, roles, features) } : route)
    .filter(route => !route.children || route.children.length > 0)
}

const permission = {
  state: {
    routers: constantRouterMap,
    addRouters: [],
    topRouters:[],
    topTitle:'',
    menuIndex:0
  },
  getters:{
    permission_routers: state => state.routers, // 所有路由
    addRouters: state => state.addRouters,  // 权限过滤路由
    topRouters: state => state.topRouters,  // 顶部三级路由
    topTitle:state => state.topTitle, // 顶部的title
    menuIndex:state => state.menuIndex, // 顶部菜单的index
  },
  mutations: {
    SET_ROUTERS: (state, routers) => {
      state.addRouters = routers // 权限路由
      state.routers = constantRouterMap.concat(routers) // 总路由
    },
    CLICK_INNER_LEFT_MENU:(state,data) => { // titleList:arr
        state.topRouters = data.titleList;
    },
    CLICK_TOP_MENU:(state,data) => {
      state.topTitle = data.title
      state.menuIndex = data.menuIndex

    },
  },
  actions: {
    // 根据角色，重新设置权限路由;并保存到vuex中,SET_ROUTERS;
    GenerateRoutes({ commit }, data) {
      return new Promise(resolve => {
        let roles = data.roles;
        // 管理员也要经过 meta.roles 过滤，避免把平台授权入口暴露给普通租户管理员。
        let accessedRouters = filterAsyncRouter(asyncRouterMap, roles, data.features || [])
        commit('SET_ROUTERS', accessedRouters)
        resolve()
      })
    },
    ClickLeftInnerMenu({ commit },data) {
      commit('CLICK_INNER_LEFT_MENU',data)
    },
    ClickTopMenu({ commit },data) {
      commit('CLICK_TOP_MENU',data)
    }
  }
}

export default permission
