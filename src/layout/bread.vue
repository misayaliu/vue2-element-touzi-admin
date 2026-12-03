<template>
  <div class="breadcrumbs workspace-wrap">
    <el-breadcrumb aria-label="当前位置" separator="/">
      <el-breadcrumb-item v-for="title in titles" :key="title">{{ title }}</el-breadcrumb-item>
    </el-breadcrumb>
  </div>
</template>

<script>
import { resolveRouteTitle } from '@/utils/routeTitle'
export default {
  computed: {
    titles() {
      const titles = this.$route.matched.slice(1).filter(route => route.meta.title)
        .map(route => resolveRouteTitle(this, route))
      return [...new Set([this.$store.getters.roles.includes('platform-workspace') ? '平台工作台' : '工作台', ...titles])]
    }
  }
}
</script>

<style scoped>
.breadcrumbs { display: flex; align-items: center; padding-block: 15px 0; }
.breadcrumbs ::v-deep .el-breadcrumb__inner { color: var(--erp-muted); font-size: 12px; }
.breadcrumbs ::v-deep .el-breadcrumb__item:last-child .el-breadcrumb__inner { color: var(--erp-ink); font-weight: 600; }
@media (max-width: 760px) {
  .breadcrumbs { padding-top: 12px; }
}
</style>
