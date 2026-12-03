<template>
  <el-dialog title="物流轨迹" :visible.sync="visible" width="min(560px, 94vw)" append-to-body custom-class="parcel-tracking-dialog" @close="invalidate">
    <div class="tracking-reference"><strong v-if="trackingNumber">{{ trackingNumber }}</strong><span v-if="carrier">{{ carrier }}</span></div>
    <section class="tracking-events" v-loading="loading" :aria-busy="String(loading)">
      <el-alert v-if="message" :title="message" :type="messageType" :closable="false" show-icon />
      <el-timeline v-if="events.length" class="parcel-timeline">
        <el-timeline-item v-for="(event, index) in events" :key="index" :timestamp="event.time" placement="top" :type="index === 0 ? 'primary' : undefined">
          <p>{{ event.description }}</p>
        </el-timeline-item>
      </el-timeline>
    </section>
    <div slot="footer" class="tracking-footer">
      <el-button size="small" :loading="loading" :disabled="!canRefresh" icon="el-icon-refresh" @click="load">刷新轨迹</el-button>
    </div>
  </el-dialog>
</template>

<script>
import { getInboundTrackingEvents, getOrderTrackingEvents } from '@/api/warehouse'

export default {
  name: 'WarehouseTrackingDialog',
  data() {
    return { visible: false, loading: false, request: null, sequence: 0, trackingNumber: '', carrier: '', events: [], message: '', state: '' }
  },
  computed: {
    canRefresh() { return !!this.request },
    messageType() { return ['UNAVAILABLE', 'AUTH_REQUIRED'].includes(this.state) ? 'warning' : 'info' }
  },
  methods: {
    openOrder(order, trackingNumber, carrier, source = 'WAREHOUSE') {
      return this.open(trackingNumber, carrier, () => getOrderTrackingEvents(order, trackingNumber, source))
    },
    openInbound(bill, scope) {
      return this.open(bill.trackingNumber, bill.carrier, () => getInboundTrackingEvents(bill.id, scope))
    },
    open(trackingNumber, carrier, request) {
      Object.assign(this, { trackingNumber, carrier, request, visible: true, events: [], message: '', state: '' })
      return this.load()
    },
    async load() {
      const sequence = ++this.sequence
      this.loading = true
      this.message = ''
      try {
        const { data } = await this.request()
        if (sequence !== this.sequence) return
        Object.assign(this, { events: data.events || [], state: data.state, message: data.message,
          carrier: data.carrier || this.carrier, trackingNumber: data.trackingNumber || this.trackingNumber })
      } catch (error) {
        if (sequence === this.sequence) {
          this.state = 'UNAVAILABLE'
          this.message = error.message || '暂时无法查询物流轨迹，请稍后重试'
        }
      } finally { if (sequence === this.sequence) this.loading = false }
    },
    invalidate() { this.sequence++; this.loading = false }
  }
}
</script>

<style scoped>
.tracking-reference { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 12px; overflow-wrap: anywhere; }
.tracking-reference strong { color: #182230; font-size: 15px; }
.tracking-reference span { color: #59667a; }
.tracking-events { min-height: 58px; max-height: min(52vh, 420px); overflow-y: auto; }
.parcel-timeline { margin: 3px 0 0 4px; padding: 0 12px 0 1px; }
.parcel-timeline p { line-height: 1.55; overflow-wrap: anywhere; }
.tracking-footer { display: flex; justify-content: flex-end; }
</style>
