<template>
  <el-dialog title="Ozon FBS 交运" :visible.sync="visible" width="820px"
    :close-on-click-modal="!working" :close-on-press-escape="!working" :show-close="!working">
    <section class="carriages" v-loading="working">
      <div class="controls">
        <el-select v-model="shop" placeholder="选择已授权店铺" @change="clearResults">
          <el-option v-for="item in shops" :key="item.clientId" :value="item.clientId" :label="item.name" />
        </el-select>
        <el-date-picker v-model="day" type="date" value-format="yyyy-MM-dd" placeholder="交运日期" @change="clearResults" />
        <el-button icon="el-icon-search" :disabled="!shop || !day" @click="load">查询交运</el-button>
      </div>
      <el-table v-if="groups" :data="groups" size="small" empty-text="Ozon 未返回该日的配送方式">
        <el-table-column label="配送方式" min-width="185" v-slot="{ row }">
          <strong>{{ row.name || row.methodId }}</strong>
          <span class="secondary">{{ row.warehouse }}</span>
        </el-table-column>
        <el-table-column label="交运地点" prop="dropoffAddress" min-width="130" />
        <el-table-column label="已组包" prop="ready" width="78" />
        <el-table-column label="交运批次" min-width="200" v-slot="{ row }">
          <div class="actions">
            <el-button v-for="batch in row.carriages" :key="batch.id" size="mini" plain @click="openReview(row, batch.id)">
              {{ batch.id }} · {{ status(batch.status) }}
            </el-button>
            <el-button v-if="row.canCreate" size="mini" type="primary" plain @click="create(row)">创建批次</el-button>
          </div>
        </el-table-column>
      </el-table>
      <article v-if="review" class="review">
        <div class="review-header">
          <div><h3>交运批次 {{ review.id }}</h3><span class="secondary">{{ group.name }} · {{ review.postings.length }} 个货件</span></div>
          <el-tag>{{ status(review.status) }}</el-tag>
          <el-button size="mini" icon="el-icon-refresh" @click="openReview(group, review.id)">刷新批次</el-button>
        </div>
        <el-alert v-if="review.operationState && !review.canGetBarcode"
          title="等待 Ozon 确认交运结果，请刷新批次状态。" type="warning" :closable="false" show-icon />
        <div v-if="review.postings.length" class="postings" aria-label="交运货件清单">
          <span v-for="id in review.postings" :key="id">{{ id }}</span>
        </div>
        <div class="controls review-controls">
          <template v-if="review.canApprove">
            <el-checkbox v-model="verified">我已核对以上货件，准备交运</el-checkbox>
            <label v-if="review.entrustedAcceptance" class="container-count">集装件数
              <el-input-number v-model="containers" size="mini" :min="1" :max="9999" :precision="0" />
            </label>
            <el-button type="primary" size="small" :disabled="!verified" @click="approve">确认交运</el-button>
          </template>
          <template v-if="review.canGetBarcode">
            <el-button size="small" @click="download('barcode')">下载交运条码</el-button>
            <el-button v-if="review.canGetDocuments" size="small" @click="download('documents')">下载交运文件</el-button>
            <el-button size="small" @click="getBarcode">显示条码值</el-button>
            <span v-if="barcode" class="barcode">{{ barcode }}</span>
          </template>
        </div>
      </article>
    </section>
  </el-dialog>
</template>

<script>
import { getOzonStores, listOzonCarriages, ozonCarriage } from '@/api/ozon'

const statuses = { new: '待确认', formed: '已确认', confirmed: '已确认', received: '接收中',
  sended: '已交运', shipped: '已交运', closed: '已完成', completed: '已完成', cancelled: '已取消' }

export default {
  data() {
    return { visible: false, working: false, shops: [], shop: '', day: '', groups: null,
      group: null, review: null, verified: false, containers: undefined, barcode: '' }
  },
  methods: {
    open() {
      this.visible = true
      this.day = new Date().toISOString().slice(0, 10)
      this.clearResults()
      return this.run(async () => {
        this.shops = (await getOzonStores()).data || []
        if (!this.shops.some(item => item.clientId === this.shop)) this.shop = this.shops.length === 1 ? this.shops[0].clientId : ''
      })
    },
    async run(action) {
      if (this.working) return
      this.working = true
      try { await action() } catch (_) { /* API interceptor displays request errors. */ }
      finally { this.working = false }
    },
    clearResults() { this.groups = null; this.group = null; this.review = null; this.barcode = '' },
    selection(group) { return { day: this.day, methodId: group.methodId, departure: group.departure } },
    async refreshGroups() { this.groups = (await listOzonCarriages(this.shop, this.day)).data },
    load() {
      this.clearResults()
      return this.run(this.refreshGroups)
    },
    async setReview(group, id) {
      this.review = (await ozonCarriage(this.shop, '/' + id + '/review', this.selection(group))).data
      this.group = group
      const summary = group.carriages.find(batch => batch.id === id)
      if (summary) summary.status = this.review.status
      this.verified = false
      this.containers = undefined
      this.barcode = ''
    },
    openReview(group, id) { return this.run(() => this.setReview(group, id)) },
    async create(group) {
      try {
        await this.$confirm('Ozon 会按选定配送方式和日期归集待交运货件。创建后请核对平台清单。', '创建交运批次', { type: 'warning' })
      } catch (_) { return }
      return this.run(async () => {
        const { data: id } = await ozonCarriage(this.shop, '', this.selection(group))
        this.$message.success('已创建 Ozon 交运批次 ' + id)
        await this.refreshGroups()
        const updated = this.groups.find(row => row.carriages.some(batch => batch.id === id))
        if (updated) await this.setReview(updated, id)
      })
    },
    approve() {
      return this.run(async () => {
        const { id, postings } = this.review
        try {
          await ozonCarriage(this.shop, '/' + id + '/approve', {
            ...this.selection(this.group), postings, containers: this.containers
          })
          this.$message.success('已提交 Ozon 交运确认')
        } finally {
          this.verified = false
          await this.setReview(this.group, id)
        }
      })
    },
    getBarcode() {
      return this.run(async () => {
        this.barcode = (await ozonCarriage(this.shop, '/' + this.review.id + '/barcode', this.selection(this.group))).data
      })
    },
    download(type) {
      return this.run(async () => {
        const response = await ozonCarriage(this.shop, '/' + this.review.id + '/files/' + type, this.selection(this.group), true)
        const file = response.data
        if (!file || !['image/png', 'application/pdf'].includes(file.type)) {
          this.$message.error('Ozon 交运文件尚未就绪')
          return
        }
        const url = URL.createObjectURL(file)
        const link = document.createElement('a')
        link.href = url
        link.download = 'ozon-' + this.review.id + (type === 'barcode' ? '.png' : '.pdf')
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
    },
    status(value) { return statuses[value] || value || '—' }
  }
}
</script>

<style scoped>
.carriages { min-height: 145px; }
.controls,.actions,.review-header { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.controls { margin-bottom: 12px; }
.secondary { display: block; color: #68788e; }
.actions .el-button { margin: 0; }
.review { margin-top: 16px; padding: 14px; border: 1px solid #dae4f2; border-radius: 8px; background: #f8faff; }
.review-header { margin-bottom: 12px; }
.review-header > div { flex: 1; }
h3 { margin: 0 0 4px; font-size: 16px; color: #22344b; }
.postings { display: flex; flex-wrap: wrap; gap: 6px 14px; max-height: 150px; overflow: auto; padding: 10px 0; }
.postings span,.barcode { font-family: monospace; }
.review-controls { margin: 10px 0 0; }
.container-count { display: flex; gap: 8px; align-items: center; }
</style>
