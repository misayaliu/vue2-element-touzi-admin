import Vue from 'vue'
import App from './App'
import router from './router'
import store from './store/'
// 'development',use package;'production':use cdn;
import ElementUI from 'element-ui'
Vue.use(ElementUI, { size: 'mini'});
import('element-ui/lib/theme-chalk/index.css')
import 'flag-icons/css/flag-icons.min.css'

import './components/iconSvg' // iconSvg


import CountryFlag from 'vue-country-flag'
Vue.component('vue-country-flag', CountryFlag)

import '@/permission' // permission control

// i18n国际化
import i18n from "@/lang";
import echarts from 'echarts'
Vue.prototype.$echarts = echarts

Vue.config.productionTip = false;

// A browser refresh starts a new SignList search context. Keep the existing
// session persistence for normal menu navigation, but do not restore stale
// filters after F5 / Ctrl+R.
const navigationEntry = window.performance && window.performance.getEntriesByType
  ? window.performance.getEntriesByType('navigation')[0]
  : null
const legacyReload = window.performance && window.performance.navigation
  && window.performance.navigation.type === 1
if ((navigationEntry && navigationEntry.type === 'reload') || legacyReload) {
  window.sessionStorage.removeItem('orderSign.searchFilters')
}

// A user may keep an old page open while a new hashed frontend release is
// activated. Recover once from a missing lazy chunk by requesting the latest
// index document with a cache-busting URL instead of leaving a broken screen.
const chunkRecoveryKey = 'aiunit.chunkRecoveryAt'
function recoverFromStaleChunk(error) {
  const message = String(error && (error.message || error.reason || error) || '')
  if (!/ChunkLoadError|Loading chunk [\w-]+ failed|Unexpected token ['"]?</i.test(message)) return
  const now = Date.now()
  const previous = Number(window.sessionStorage.getItem(chunkRecoveryKey) || 0)
  if (now - previous < 30000) return
  window.sessionStorage.setItem(chunkRecoveryKey, String(now))
  const target = new URL(window.location.href)
  target.searchParams.set('__asset_reload', String(now))
  window.location.replace(target.toString())
}
router.onError(recoverFromStaleChunk)
window.addEventListener('unhandledrejection', event => recoverFromStaleChunk(event.reason))
window.addEventListener('error', event => recoverFromStaleChunk(event.error || event.message))



new Vue({
  router,
  store,
  i18n,  // 便于可以直接在组件中通过this.$i18n使用，也可以按需引用
  render: h => h(App),
}).$mount('#app')
