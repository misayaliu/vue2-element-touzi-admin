<template>
  <div class="official">
    <a href="#official-content" class="skip-link">跳到主要内容</a>
    <header class="site-header nav">
      <div class="site-width wrap header-row">
        <router-link class="brand" :to="{ name: 'officialHome' }" :aria-label="brandName + ' 官网'">
          <img :src="logo" width="36" height="36" alt="" />
          <span>{{ brandChineseName }} <small>{{ brandName }}</small></span>
        </router-link>
        <nav aria-label="官网导航">
          <a class="nav-promotions" href="#warehouse-promotions">合作仓推广</a>
          <router-link :to="{ name: 'applyWarehouse' }">仓库入驻</router-link>
          <router-link class="btn primary sign-link" :to="{ name: 'login' }">登录平台</router-link>
        </nav>
      </div>
    </header>

    <main id="official-content" tabindex="-1">
      <section class="hero" data-enter data-compose="centred" aria-labelledby="official-title">
        <div class="site-width wrap hero-inner">
          <div class="hero-copy">
            <h1 id="official-title" data-enter-whole>{{ brandName }}</h1>
            <p class="hero__lead">{{ brandSubtitle }}</p>
            <div class="hero-actions">
              <router-link class="btn primary" :to="{ name: 'login' }">登录平台 <span aria-hidden="true">↗</span></router-link>
              <router-link class="btn secondary" :to="{ name: 'applyWarehouse' }">申请仓库入驻</router-link>
            </div>
          </div>
          <div ref="heroVisual" class="hero-visual" data-enter-media data-visual data-moment="cursor-spotlight" data-moment-opts='{"rest":[0.54,0.12],"radius":480}'>
            <div class="app-frame" aria-label="待处理订单界面示例">
              <aside class="sample-sidebar" aria-hidden="true">
                <div class="sample-brand"><img :src="logo" alt="" width="23" height="23" /> Bayline</div>
                <span>工作台</span><strong>待处理订单</strong><span>已发货订单</span><span>仓库库存</span>
              </aside>
              <div class="sample-main">
                <div class="sample-top"><strong>待处理订单</strong><span>界面示例</span></div>
                <div class="sample-tabs"><b>待处理</b><span>待发货</span><span>全部待履约</span></div>
                <div v-for="row in sampleOrders" :key="row.id" class="sample-order">
                  <img :src="row.logo" :alt="row.platform" width="33" height="33" />
                  <div><b>{{ row.name }}</b><small>{{ row.id }} · {{ row.platform }}</small></div>
                  <span class="sample-stage" :class="{ packing: row.stage === '打包中' }">{{ row.stage }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="warehouse-promotions" class="promotions" aria-labelledby="promotion-title">
        <div class="site-width wrap promotion-inner">
          <div class="promotion-header">
            <h2 id="promotion-title">合作仓推广</h2>
            <router-link class="link" :to="{ name: 'warehouseApplicationStatus' }">查询入驻进度 <span aria-hidden="true">↗</span></router-link>
          </div>
          <p v-if="loading" class="ad-status" role="status">正在加载推广…</p>
          <div v-else-if="failed" class="ad-status">
            <p role="alert">推广暂时无法加载。</p>
            <button type="button" class="btn secondary" @click="loadAds">重新加载</button>
          </div>
          <div v-else-if="ads.length" class="ad-grid">
            <article v-for="ad in ads" :key="ad.id" class="card ad-card">
              <div v-if="ad.hasImage && !unavailable[ad.id]" class="ad-visual m-zoom">
                <img :src="adImage(ad)" :alt="ad.title" width="560" height="290" loading="lazy" @error="$set(unavailable, ad.id, true)" />
              </div>
              <div class="ad-copy">
                <h3>{{ ad.title }}</h3>
                <p>{{ ad.body }}</p>
                <a v-if="ad.linkUrl" class="link" :href="ad.linkUrl" target="_blank" rel="noopener noreferrer">
                  {{ ad.linkLabel }} <span aria-hidden="true">↗</span>
                </a>
              </div>
            </article>
          </div>
          <div v-else class="warehouse-invite">
            <div>
              <h3>让跨境卖家找到你的仓库</h3>
              <p>提交仓库所在城市、联系方式和服务范围。审核通过后，即可管理合作客户和订单作业。</p>
              <router-link class="btn secondary" :to="{ name: 'applyWarehouse' }">申请仓库入驻 <span aria-hidden="true">↗</span></router-link>
            </div>
            <div class="warehouse-path" data-visual aria-label="入驻流程">
              <ol><li><i class="el-icon-document" aria-hidden="true" />提交仓库资料</li><li><i class="el-icon-circle-check" aria-hidden="true" />平台审核</li><li><i class="el-icon-office-building" aria-hidden="true" />开通仓库账号</li></ol>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer closing">
      <div class="site-width wrap footer-row">
        <span>{{ brandChineseName }} · {{ brandName }}</span>
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">粤ICP备2023043241号</a>
      </div>
    </footer>
  </div>
</template>

<script>
import { brandLogo as logo, brandChineseName, brandName, brandSubtitle } from '@/utils/brand'
import shopee from '@/assets/img/shopee-logo.svg'
import tiktok from '@/assets/img/tiktok-shop-logo.svg'
import { getWebsiteAds, noticeImageUrl } from '@/api/workspaceNotices'

const sampleOrders = [
  { id: 'DEMO-1048', platform: 'Shopee', logo: shopee, name: '收纳整理套装', stage: '待拣货' },
  { id: 'DEMO-1047', platform: 'TikTok Shop', logo: tiktok, name: '旅行收纳袋', stage: '打包中' },
  { id: 'DEMO-1046', platform: 'Shopee', logo: shopee, name: '桌面置物架', stage: '待出库' }
]

export default {
  data: () => ({ logo, brandChineseName, brandName, brandSubtitle, sampleOrders, ads: [], loading: true, failed: false, unavailable: {} }),
  mounted() {
    const stylesheet = document.createElement('link')
    stylesheet.rel = 'stylesheet'
    stylesheet.href = '/assets/official-motion/motion.css'
    document.head.appendChild(stylesheet)
    this.motionStyle = stylesheet
    import(/* webpackIgnore: true */ '/assets/official-motion/motion.js').then(module => {
      if (stylesheet.isConnected) module.init()
    }).catch(() => {})
    const visual = this.$refs.heroVisual
    import(/* webpackIgnore: true */ '/assets/moments/moments.js').then(async module => {
      const moment = await module.mount(visual)
      if (stylesheet.isConnected) this.heroMoment = moment
      else if (moment) moment.destroy()
    }).catch(() => {})
    this.loadAds()
  },
  beforeDestroy() {
    this.motionStyle.remove()
    if (this.heroMoment) this.heroMoment.destroy()
  },
  methods: {
    async loadAds() {
      this.loading = true
      this.failed = false
      this.unavailable = {}
      try { this.ads = (await getWebsiteAds()).data }
      catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    adImage(ad) { return noticeImageUrl(ad.id, ad.revision, 'WEBSITE') }
  }
}
</script>

<style scoped>
.official {
  --site-bg: #eef0f3; --site-surface: #fff; --site-ink: #0b0c0e; --site-muted: #505964;
  --site-accent: #1f2de6; --site-line: #d2d9e3;
  background: var(--site-bg); color: var(--site-ink); font-family: "Funnel Sans", var(--erp-font);
  line-height: 1.55; min-height: 100vh;
}
.official * { box-sizing: border-box; font-family: inherit; }
.official a { color: inherit; text-decoration: none; }
.official :is(a, button):focus-visible { outline: 2px solid var(--site-accent); outline-offset: 4px; }
.site-width { width: min(1240px, calc(100% - clamp(32px, 9vw, 152px))); margin-inline: auto; }
.skip-link { position: absolute; z-index: 3; left: 12px; top: 8px; padding: 10px 14px; background: white; transform: translateY(-160%); }
.skip-link:focus { transform: none; }
.site-header { border-bottom: 1px solid var(--site-line); background: #f7f8fa; }
.header-row, .footer-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 68px; }
.brand, .site-header nav { display: flex; align-items: center; gap: clamp(12px, 2.25vw, 30px); }
.brand { flex: 0 0 auto; gap: 10px; font-size: 18px; font-weight: 700; }
.brand img, .sample-brand img { border-radius: 7px; object-fit: contain; }
.brand small { color: var(--site-muted); margin-left: 2px; font-size: 12px; }
.site-header nav a { display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; font-weight: 600; }
.site-header nav a:hover, .official .link:hover { text-decoration: underline; text-underline-offset: 4px; }
.btn { min-height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 12px; border: 1px solid transparent; border-radius: 8px; padding: 0 19px; font: inherit; font-weight: 650; cursor: pointer; white-space: nowrap; }
.official .primary { background: var(--site-accent); color: #fff; }
.official .secondary { background: var(--site-surface); border-color: var(--site-line); color: var(--site-ink); }
.hero { min-height: 100svh; display: grid; align-items: center; background: radial-gradient(ellipse at 50% 96%, #d6deff, transparent 62%); overflow: hidden; }
.hero-inner { padding: clamp(45px, 7.5vh, 92px) 0 38px; }
.hero-copy { text-align: center; }
.hero h1, .promotion-header h2, .warehouse-invite h3 { font-family: "Funnel Display", var(--erp-font); }
.hero h1 { font-size: clamp(38px, 5.5vw, 78px); line-height: 1.13; letter-spacing: -.055em; font-weight: 650; margin: 0; }
.hero__lead { margin: 17px auto 0; max-width: 32em; color: var(--site-muted); font-size: clamp(15px, 1.5vw, 21px); }
.hero-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin: 24px 0 0; }
.hero-visual { position: relative; overflow: hidden; margin: clamp(27px, 5vh, 50px) auto 0; padding: clamp(12px, 3vw, 33px); border-radius: 19px; border: 1px solid #bdc9ea; background: #dfe5fa; isolation: isolate; }
.app-frame { position: relative; display: grid; grid-template-columns: 152px minmax(0, 1fr); border: 1px solid #ced6e8; border-radius: 12px; overflow: hidden; background: #f6f7fb; box-shadow: 0 18px 35px #38496b21; text-align: left; }
.sample-sidebar { display: flex; flex-direction: column; gap: 5px; padding: 15px 12px; background: #fff; border-right: 1px solid #e2e6f0; font-size: 12px; }
.sample-sidebar > :is(span, strong) { border-radius: 5px; padding: 7px 8px; color: #4b566a; }
.sample-sidebar strong { color: #2837b8; background: #edf0ff; }
.sample-brand { display: flex; gap: 7px; align-items: center; margin: 0 0 9px 4px; font-weight: 700; }
.sample-main { padding: clamp(12px, 2vw, 23px); min-width: 0; display: grid; gap: 8px; }
.sample-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.sample-top strong { font-size: clamp(16px, 2vw, 24px); }
.sample-top span, .sample-order small { font-size: 11px; color: #505b70; }
.sample-tabs { display: flex; gap: 16px; font-size: 12px; border-bottom: 1px solid #d8dfed; color: #525c6e; }
.sample-tabs > * { padding-bottom: 8px; }
.sample-tabs b { color: #2433d8; box-shadow: inset 0 -2px #2433d8; }
.sample-order { display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: 9px; align-items: center; padding: 9px 10px; border: 1px solid #e1e6ef; border-radius: 6px; background: #fff; font-size: 13px; }
.sample-order img { object-fit: contain; padding: 5px; border-radius: 5px; background: #f6f7fa; }
.sample-order small { display: block; overflow-wrap: anywhere; }
.sample-stage { padding: 2px 7px; border-radius: 5px; color: #243295; background: #eef1ff; white-space: nowrap; font-size: 11px; }
.sample-stage.packing { color: #7c4d0b; background: #fff3de; }
.promotions { min-height: 100svh; display: grid; align-items: center; background: var(--site-surface); border-top: 1px solid var(--site-line); }
.promotion-inner { padding-block: clamp(45px, 8vw, 100px); }
.promotion-header { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 8px 22px; margin-bottom: 23px; }
.promotion-header h2 { margin: 0; font-size: clamp(29px, 4.25vw, 54px); line-height: 1.17; letter-spacing: -.045em; }
.official .link { display: inline-flex; align-items: center; min-height: 44px; gap: 6px; color: var(--site-accent); font-size: 14px; font-weight: 650; }
.ad-status { margin: 0; color: var(--site-muted); }
.ad-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 275px),1fr)); gap: 16px; }
.ad-card { border: 1px solid var(--site-line); border-radius: 13px; overflow: hidden; background: #f6f7fb; }
.ad-visual { background: #ebedf4; overflow: hidden; }
.ad-visual img { display: block; width: 100%; height: auto; aspect-ratio: 560 / 290; object-fit: contain; }
.ad-copy { padding: 19px; overflow-wrap: anywhere; }
.ad-copy h3 { margin: 0; font-size: clamp(19px, 1.8vw, 24px); }
.ad-copy p { margin: 8px 0; white-space: pre-wrap; color: var(--site-muted); }
.warehouse-invite { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 28px; background: #eff2ff; border: 1px solid #dce2fd; border-radius: 14px; padding: clamp(22px, 4vw, 58px); }
.warehouse-invite h3 { margin: 0; font-size: clamp(25px, 3.2vw, 42px); letter-spacing: -.035em; line-height: 1.25; }
.warehouse-invite p { margin: 14px 0 22px; color: var(--site-muted); }
.warehouse-path ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; }
.warehouse-path li { display: flex; align-items: center; gap: 12px; border: 1px solid #d8e0ff; padding: 10px 13px; background: #fafbff; border-radius: 7px; color: #243295; }
.site-footer { border-top: 1px solid var(--site-line); color: var(--site-muted); font-size: 12px; }
.footer-row a { display: inline-flex; align-items: center; min-height: 44px; }
@media (max-width: 740px) {
  .app-frame { grid-template-columns: minmax(0,1fr); }
  .sample-sidebar { display: none; }
  .promotions { min-height: 0; }
  .warehouse-invite { grid-template-columns: minmax(0,1fr); }
}
@media (max-width: 470px) {
  .site-header .nav-promotions { display: none; }
  .header-row { gap: 8px; }
  .brand { font-size: 15px; gap: 6px; }
  .brand img { width: 29px; height: 29px; }
  .site-header .sign-link { padding-inline: 10px; }
  .hero-inner { padding-top: 48px; }
  .hero h1 { font-size: clamp(29px, 8.6vw, 42px); }
  .hero-visual { border-radius: 12px; }
  .sample-order img { width: 29px; height: 29px; }
}
</style>
