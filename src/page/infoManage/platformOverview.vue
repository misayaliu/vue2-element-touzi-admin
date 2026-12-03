<template>
  <main class="platform-overview">
    <header>
      <h1>平台工作台</h1>
      <p>管理租户开通、平台内容和系统运行。</p>
    </header>
    <nav class="platform-tools" aria-label="平台管理入口">
      <router-link v-for="item in tools" :key="item.name" :to="{ name: item.name }" class="platform-tool">
        <i :class="item.icon" aria-hidden="true" />
        <span><strong>{{ item.title }}</strong><small>{{ item.description }}</small></span>
        <i class="el-icon-arrow-right" aria-hidden="true" />
      </router-link>
    </nav>
  </main>
</template>

<script>
const tools = [
  { name: 'saasAuthorization', title: '租户管理', icon: 'el-icon-office-building', description: '套餐授权、模块和管理员' },
  { name: 'platformMonitor', title: '系统监控', icon: 'el-icon-odometer', description: '运行状态、数据库、服务器与接口错误' },
  { name: 'platformWarehouseApplications', title: '入驻申请', icon: 'el-icon-document-checked', description: '查看和审核仓库申请', owner: true },
  { name: 'platformAds', title: '广告栏管理', icon: 'el-icon-picture-outline', description: '管理租户工作台广告位', owner: true },
  { name: 'workspaceContent', title: '平台公告', icon: 'el-icon-bell', description: '向租户和仓库发布公告', owner: true },
  { name: 'commissionCenter', title: '抽佣账单', icon: 'el-icon-wallet', description: '佣金与收款记录', owner: true },
  { name: 'taskRunList', title: '任务运行记录', icon: 'el-icon-monitor', description: '查看同步与后台任务运行状态' }
]

export default {
  name: 'PlatformOverview',
  computed: {
    tools() { return tools.filter(item => !item.owner || this.$store.getters.roles.includes('platform-owner')) }
  }
}
</script>

<style scoped>
.platform-overview { padding-block: 26px 38px; }
.platform-overview h1 { margin: 0 0 7px; font-size: clamp(25px, 3vw, 36px); }
.platform-overview p { margin: 0; color: var(--erp-muted); }
.platform-tools { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 12px; max-width: 1120px; margin-top: 22px; }
.platform-tool { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 13px; min-height: 80px; padding: 13px 15px; border: 1px solid var(--erp-line); border-radius: var(--erp-radius); color: var(--erp-ink); background: var(--erp-surface); text-decoration: none; }
.platform-tool:hover { border-color: var(--erp-accent-line); background: var(--erp-soft); }
.platform-tool > i { color: var(--erp-primary); font-size: 18px; }
.platform-tool strong, .platform-tool small { display: block; }
.platform-tool small { margin-top: 5px; color: var(--erp-muted); line-height: 1.45; }
</style>
