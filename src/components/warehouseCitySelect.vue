<template>
  <el-cascader ref="picker" class="warehouse-city-select" :value="selected" :options="options" :props="cascaderProps"
    :disabled="disabled" :size="size" placeholder="选择省、市或区县" filterable @change="choose" />
</template>

<script>
import areas from '@/assets/datas/area.json'

const labelsByPath = new Map()
const pathsByLabel = new Map()
const legacyOption = 'saved-city'

function indexAreas(nodes, path = [], labels = []) {
  nodes.forEach(node => {
    const codes = [...path, node.value]
    const names = labels[labels.length - 1] === node.label ? labels : [...labels, node.label]
    const city = names.join(' / ')
    labelsByPath.set(codes.join('/'), city)
    if (!pathsByLabel.has(city)) pathsByLabel.set(city, codes)
    if (node.children) indexAreas(node.children, codes, names)
  })
}

indexAreas(areas)

export default {
  props: { value: String, inputId: { type: String, required: true }, disabled: Boolean, size: String },
  data: () => ({ cascaderProps: { checkStrictly: true } }),
  computed: {
    options() {
      return this.value && !pathsByLabel.has(this.value) ? [...areas, { value: legacyOption, label: this.value }] : areas
    },
    selected() {
      if (!this.value) return []
      return pathsByLabel.get(this.value) || [legacyOption]
    }
  },
  mounted() { this.$nextTick(this.setInputId) },
  methods: {
    setInputId() {
      const input = this.$refs.picker.$el.querySelector('.el-input__inner')
      if (input) input.id = this.inputId
    },
    choose(path) {
      const city = labelsByPath.get(path.join('/'))
      if (city && city !== this.value) this.$emit('input', city)
    }
  }
}
</script>

<style scoped>
.warehouse-city-select { width: min(100%, 350px); }
</style>
