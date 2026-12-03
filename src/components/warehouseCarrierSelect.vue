<template>
  <div class="warehouse-carrier-select">
    <el-select :value="selected" :disabled="disabled" filterable clearable placeholder="选择或搜索快递公司"
      aria-label="快递公司" @input="select">
      <el-option v-for="carrier in carriers" :key="carrier" :label="carrier" :value="carrier" />
      <el-option label="其他快递（手动填写）" :value="otherOption" />
    </el-select>
    <el-input v-if="selected === otherOption" :value="value" :disabled="disabled" maxlength="80"
      aria-label="其他快递公司名称" placeholder="填写其他快递公司名称" @input="$emit('input', $event.trim())" />
  </div>
</template>

<script>
const carriers = ['顺丰速运', '京东物流', '中通快递', '圆通速递', '申通快递', '韵达快递', '极兔速递',
  '中国邮政', 'EMS', '菜鸟速递', '德邦快递', '跨越速运', '安能物流', '顺心捷达']
const otherOption = '__other_carrier__'

export default {
  name: 'WarehouseCarrierSelect',
  props: { value: { type: String, default: '' }, disabled: Boolean },
  data() { return { carriers, otherOption, custom: !!this.value && !carriers.includes(this.value) } },
  computed: {
    selected() { return this.custom ? otherOption : this.value }
  },
  methods: {
    select(next) {
      this.custom = next === otherOption
      this.$emit('input', this.custom ? '' : next)
    }
  }
}
</script>

<style scoped>
.warehouse-carrier-select { display: grid; gap: 6px; min-width: 0; }
.warehouse-carrier-select .el-select { width: 100%; }
</style>
