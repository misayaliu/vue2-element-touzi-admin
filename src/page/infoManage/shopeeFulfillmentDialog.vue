<template>
  <el-dialog :visible.sync="visible" :title="labelMode ? '补充面单资料' : (order ? 'Shopee · ' + order.orderId : 'Shopee 履约')" width="680px"
    :close-on-click-modal="!working" :close-on-press-escape="!working" :show-close="!working">
    <div v-loading="working" class="body">
      <template v-if="details">
        <el-alert v-if="details.blocked" title="此订单已拦截" type="warning" :closable="false" show-icon />
        <el-empty v-if="!details.packages.length" description="平台尚未返回包裹" />
        <template v-else>
          <div class="line">
            <el-select v-if="!labelMode" v-model="packageId" @change="reset" placeholder="选择包裹">
              <el-option v-for="packet in details.packages" :key="packet.id" :value="packet.id" :label="packet.id === 'order' ? '整单包裹' : packet.id" />
            </el-select>
            <span v-else-if="packet">{{ packet.id === 'order' ? '整单包裹' : packet.id }}</span>
            <el-tag v-if="packet && !labelMode" :type="packet.local.state === 'SUBMITTED' ? 'success' : 'info'">{{ stateLabel(packet.local.state) }}</el-tag>
            <span v-if="tracking || (packet && packet.local.trackingNumber)">运单 {{ tracking || packet.local.trackingNumber }}</span>
          </div>
          <template v-if="packet">
            <el-alert v-if="['VERIFY_REQUIRED','SUBMITTING'].includes(packet.local.state)" type="warning"
              title="发货结果待核对，请在 Shopee 卖家中心查看" :closable="false" show-icon />
            <div class="line">
              <el-button v-if="canPack && !labelMode" size="small" type="primary" @click="pack">确认打包</el-button>
              <el-button v-if="canShip && (!labelMode || !methodsAvailable.length)" size="small" @click="getOptions">{{ labelMode ? '重新加载资料' : '获取发货方式' }}</el-button>
              <el-button v-if="canLabel && !labelMode" size="small" type="primary" @click="createLabel">申请面单</el-button>
              <el-button v-if="canLabel && !labelMode" size="small" @click="refreshLabel">查询面单状态</el-button>
              <el-button v-if="!labelMode" size="small" icon="el-icon-truck"
                @click="$emit('tracking', order, { packageId, trackingNumber: packet.local.trackingNumber })">物流轨迹</el-button>
              <el-button v-if="labelState === 'READY'" size="small" icon="el-icon-download" @click="downloadLabel">下载面单</el-button>
              <el-tag v-if="labelState" size="mini">{{ { READY:'面单已生成', PROCESSING:'面单生成中', FAILED:'面单生成失败', NOT_REQUESTED:'尚未申请面单' }[labelState] || labelState }}</el-tag>
            </div>
            <el-form v-if="methodsAvailable.length && canShip" label-position="top">
              <el-form-item v-if="!labelMode || methodsAvailable.length > 1" label="配送方式">
                <el-select v-model="method" @change="fields = {}">
                  <el-option v-for="item in methodsAvailable" :key="item" :value="item"
                    :label="{ pickup:'预约取件', dropoff:'自行投递', non_integrated:'自发货／回填运单' }[item]" />
                </el-select>
              </el-form-item>
              <el-form-item v-for="field in requiredFields" :key="field" :label="fieldLabels[field] || field">
                <el-select v-if="choices(field).length" v-model="fields[field]" placeholder="请选择">
                  <el-option v-for="entry in choices(field)" :key="entry.id" :value="entry.id" :label="entry.label" />
                </el-select>
                <el-input v-else v-model.trim="fields[field]" maxlength="64" autocomplete="off" />
              </el-form-item>
              <el-button :type="labelMode ? 'primary' : 'success'" :disabled="!method || (labelMode && !validFields)"
                @click="labelMode ? createLabel() : ship()">{{ labelMode ? '申请面单' : '提交给 Shopee' }}</el-button>
            </el-form>
          </template>
        </template>
      </template>
      <el-alert v-else-if="error" type="error" title="无法加载平台订单" :closable="false" show-icon />
    </div>
  </el-dialog>
</template>

<script>
import { shopeeFulfillment } from '@/api/fulfillment'

const labels = { branch_id: '投递网点', sender_real_name: '寄件人姓名', tracking_number: '运单号',
  tracking_no: '运单号', slug: '投递伙伴', address_id: '揽件地址', pickup_time_id: '揽件时段' }
const waiting = ['READY_TO_SHIP', 'RETRY_SHIP']
export default {
  name: 'ShopeeFulfillmentDialog',
  data() { return { visible: false, working: false, order: null, details: null, packageId: '', error: false,
    options: null, method: '', fields: {}, tracking: '', labelState: '', fieldLabels: labels, labelMode: false } },
  computed: {
    packet() { return this.details && this.details.packages.find(item => item.id === this.packageId) },
    canPack() { return !this.details.blocked && this.packet.local.state === 'UNPACKED' && [...waiting, 'PROCESSED'].includes(this.details.status) },
    canShip() {
      const allowed = this.labelMode ? ['UNPACKED', 'PACKED'] : ['PACKED']
      return !this.details.blocked && allowed.includes(this.packet.local.state) && waiting.includes(this.details.status)
    },
    canLabel() {
      return !this.details.blocked && ((waiting.includes(this.details.status) && ['UNPACKED', 'PACKED', 'SUBMITTED'].includes(this.packet.local.state)) ||
        ['PROCESSED', 'SHIPPED', 'TO_CONFIRM_RECEIVE', 'COMPLETED'].includes(this.details.status))
    },
    methodsAvailable() {
      const needed = (this.options && this.options.info_needed) || {}
      return ['pickup', 'dropoff', 'non_integrated'].filter(method => Array.isArray(needed[method]) ||
        (method === 'non_integrated' && Array.isArray(needed['non-integrated'])))
    },
    requiredFields() {
      if (!this.options || !this.method) return []
      const needed = this.options.info_needed
      const fields = needed[this.method] || needed['non-integrated'] || []
      return this.method === 'non_integrated' ? [...new Set([...fields, 'tracking_number'])] : fields
    },
    validFields() {
      const alternative = this.requiredFields.includes('tracking_no') && this.requiredFields.includes('sender_real_name')
      if (alternative && Boolean(this.fields.tracking_no) === Boolean(this.fields.sender_real_name)) return false
      return this.requiredFields.every(field => (alternative && ['tracking_no', 'sender_real_name'].includes(field)) || this.fields[field])
    }
  },
  watch: { visible(value) { if (!value) this.$emit('closed') } },
  methods: {
    async open(order, settings = {}) {
      this.labelMode = Boolean(settings.labelPackage)
      this.order = order; this.details = null; this.error = false; this.packageId = ''; this.reset(); this.visible = true
      await this.run(async () => {
        try {
          await this.refresh()
          if (settings.labelPackage && this.details.packages.some(packet => packet.id === settings.labelPackage)) {
            this.packageId = settings.labelPackage
          }
        } catch (_) { this.error = true }
      })
      if (this.visible && this.labelMode && this.packet && this.canShip) await this.getOptions()
    },
    async refresh() {
      this.details = (await shopeeFulfillment(this.order)).data
      if (this.details.packages.length === 1) this.packageId = this.details.packages[0].id
    },
    reset() { this.options = null; this.method = ''; this.fields = {}; this.tracking = ''; this.labelState = '' },
    path(endpoint) { return `/packages/${encodeURIComponent(this.packageId)}/${endpoint}` },
    async run(action) {
      if (this.working) return
      this.working = true
      try { await action() } catch (_) { /* Request errors are shown by the interceptor. */ } finally { this.working = false }
    },
    pack() { return this.run(async () => { this.packet.local = (await shopeeFulfillment(this.order, this.path('packed'), 'put')).data }) },
    getOptions() { return this.run(this.loadOptions) },
    async loadOptions() {
      this.options = (await shopeeFulfillment(this.order, this.path('options'))).data
      this.method = this.methodsAvailable.length === 1 ? this.methodsAvailable[0] : ''
      this.fields = {}
      if (!this.methodsAvailable.length) this.$message.warning('Shopee 暂未返回可用资料')
    },
    choices(field) {
      const pickup = (this.options && this.options.pickup) || {}
      const dropoff = (this.options && this.options.dropoff) || {}
      const addresses = pickup.address_list || []
      const address = addresses.find(item => String(item.address_id) === this.fields.address_id)
      const options = {
        address_id: addresses,
        pickup_time_id: address ? address.time_slot_list : [],
        branch_id: dropoff.branch_list,
        slug: dropoff.slug_list
      }[field]
      return Array.isArray(options) ? options.map(item => ({ id: String(item[field] || item),
        label: String(item.address || item.branch_name || item.date || item.name || item[field] || item) })) : []
    },
    async ship() {
      try { await this.$confirm('确认把配送资料提交给 Shopee？', '安排物流', { type: 'warning' }) } catch (_) { return }
      return this.run(async () => {
        try {
          this.packet.local = (await shopeeFulfillment(this.order, this.path('ship'), 'post',
            { method: this.method, fields: this.fields })).data
          this.$message.success('Shopee 已接收发货请求')
        } catch (_) { await this.refresh() }
      })
    },
    createLabel() { return this.run(async () => {
      const input = this.labelMode ? { arrange: true, method: this.method, fields: this.fields } : { arrange: true }
      const { data } = await shopeeFulfillment(this.order, this.path('label-workflow'), 'post', input)
      if (data.state === 'NEED_SHIPPING') {
        this.labelMode = true
        await this.loadOptions()
        return
      }
      if (['SHIP_VERIFY', 'UNAVAILABLE'].includes(data.state)) {
        this.$message.warning({ SHIP_VERIFY: '请到 Shopee 核对订单状态',
          UNAVAILABLE: '当前订单状态无法申请面单' }[data.state])
        return
      }
      this.visible = false
      this.$emit('label-started', this.order)
    }) },
    refreshLabel() { return this.run(async () => {
      this.labelState = (await shopeeFulfillment(this.order, this.path('label'))).data
    }) },
    downloadLabel() { return this.run(async () => {
      const response = await shopeeFulfillment(this.order, this.path('label/file'), 'get', undefined, true)
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `${this.order.orderId}.${response.data.type.includes('zip') ? 'zip' : 'pdf'}`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }) },
    stateLabel(state) { return { UNPACKED: '待打包', PACKED: '已打包', SUBMITTED: '已安排物流', VERIFY_REQUIRED: '待核对', SUBMITTING: '提交中' }[state] || state }
  }
}
</script>

<style scoped>
.body { min-height: 140px; }
.line { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: 12px 0; }
.line .el-button + .el-button { margin-left: 0; }
</style>
