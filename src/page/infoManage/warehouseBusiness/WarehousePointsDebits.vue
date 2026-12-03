<template>
  <section v-loading="loading" class="wb-panel wb-points-debits" aria-labelledby="wb-debit-records">
    <div class="wb-toolbar"><div><h3 id="wb-debit-records">积分扣减记录</h3></div></div>
    <el-alert v-if="failed" type="error" title="扣减记录加载失败" :closable="false">
      <el-button size="mini" @click="load">重试</el-button>
    </el-alert>
    <div v-else class="wb-scroll">
      <table class="wb-table">
        <thead><tr><th v-if="operator" scope="col">客户</th><th scope="col">订单号</th>
          <th scope="col">扣减积分</th><th scope="col">出库时间</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td v-if="operator">{{ row.sellerName }}</td>
            <td>{{ row.orderId }} <small>{{ platforms[row.platform] || row.platform }}</small></td>
            <td class="wb-money">{{ money(row.points) }} 积分</td><td>{{ dateTime(row.createdAt) }}</td>
          </tr>
          <tr v-if="!rows.length"><td :colspan="operator ? 4 : 3" class="wb-empty-row">暂无积分扣减记录</td></tr>
        </tbody>
      </table>
    </div>
    <el-pagination v-if="total > 20" :current-page="page" :page-size="20" :total="total"
      layout="prev, pager, next" small @current-change="changePage" />
  </section>
</template>

<script>
import { getWarehousePointsDebits } from '@/api/warehouseNetwork'
import { money, dateTime } from './display'

export default {
  props: { operator: Boolean, linkId: Number },
  data() {
    return {
      rows: [], total: 0, page: 1, request: 0, loading: false, failed: false,
      platforms: { shopee: 'Shopee', tiktok: 'TikTok Shop', ozon: 'Ozon' }
    }
  },
  watch: {
    linkId() { this.changePage(1) }
  },
  created() { this.load() },
  beforeDestroy() { this.request++ },
  methods: {
    money, dateTime,
    changePage(page) {
      this.page = page
      this.load()
    },
    async load() {
      const request = ++this.request
      this.failed = false
      this.loading = true
      try {
        const response = await getWarehousePointsDebits({ linkId: this.linkId, page: this.page })
        if (request !== this.request) return
        this.rows = response.data.rows
        this.total = response.data.total
      } catch (error) {
        if (request === this.request) this.failed = true
      } finally {
        if (request === this.request) this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.wb-points-debits { margin-top: 16px; padding: 20px; }
.wb-points-debits .el-pagination { margin-top: 12px; }
</style>
