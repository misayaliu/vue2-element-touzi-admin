// import Vue from 'vue'
import Mock from 'mockjs'
// process.env.NODE_ENV === "development" ? Vue.use(Mock) : null;

import userAPI from './user'

// 设置全局延时 没有延时的话有时候会检测不到数据变化 建议保留
Mock.setup({
    timeout: '300-600'
})

// user相关
// Mock.mock(/\/user\/login/, 'get', userAPI.login)
Mock.mock(/\/user\/logout/, 'get', userAPI.logout)
// 登录用户信息由后端 Session 返回，避免 Mock 只识别 admin/editor 导致真实员工无法生成路由。
Mock.mock(/\/user\/list\/get/, 'get', userAPI.getUserList)

export default Mock;
