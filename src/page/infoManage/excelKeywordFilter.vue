<template>
  <div class="excel-filter-page">
    <div class="page-heading">
      <div>
        <h2>Excel 关键词筛选</h2>
        <p>上传商品表并输入多个关键词；任意一个关键词命中就保留，导出时删除其余商品行并保持原 Excel 格式。</p>
      </div>
      <el-tag type="info" effect="plain">OR 匹配</el-tag>
    </div>

    <section class="filter-panel">
      <div class="upload-column">
        <div class="field-title">1. 上传 Excel</div>
        <el-upload
          ref="upload"
          drag
          action="#"
          :auto-upload="false"
          :limit="1"
          :on-change="handleFileChange"
          :on-remove="handleFileRemove"
          :on-exceed="handleFileExceed"
          accept=".xls,.xlsx"
        >
          <i class="el-icon-upload" />
          <div class="el-upload__text">将 Excel 拖到此处，或<em>点击选择</em></div>
          <div slot="tip" class="el-upload__tip">支持 .xls / .xlsx，最大 20MB；文件只用于本次筛选，不入库。</div>
        </el-upload>
      </div>
      <div class="keyword-column">
        <div class="field-title">2. 输入关键词</div>
        <el-input
          v-model="keywordText"
          type="textarea"
          :rows="7"
          maxlength="5000"
          show-word-limit
          placeholder="每行一个关键词，也支持逗号或分号分隔&#10;例如：&#10;宋 Pro&#10;通用&#10;Universal"
        />
        <div class="keyword-preview">
          <span>已识别 {{ keywords.length }} 个：</span>
          <el-tag v-for="item in visibleKeywords" :key="item" size="mini" closable @close="removeKeyword(item)">{{ item }}</el-tag>
          <span v-if="keywords.length > visibleKeywords.length">还有 {{ keywords.length - visibleKeywords.length }} 个</span>
        </div>
      </div>
      <div class="action-column">
        <el-button type="primary" icon="el-icon-search" :loading="loading" :disabled="!canFilter" @click="runFilter">开始筛选</el-button>
        <el-button icon="el-icon-refresh-left" :disabled="loading" @click="reset">重置</el-button>
        <p>不区分大小写并忽略空格、横线等差异；车型词也会带出同品牌未标具体型号的全系商品。</p>
      </div>
    </section>

    <template v-if="result">
      <section class="summary-row">
        <div class="summary-card"><span>扫描数据行</span><strong>{{ result.scannedRows || 0 }}</strong></div>
        <div class="summary-card summary-card--primary"><span>筛选命中</span><strong>{{ result.matchedRows || 0 }}</strong></div>
        <div class="summary-card"><span>识别商品 ID</span><strong>{{ allProductIds.length }}</strong></div>
        <div class="summary-card"><span>命中工作表</span><strong>{{ (result.sheets || []).length }}</strong></div>
        <div class="summary-actions">
          <el-button icon="el-icon-document-copy" :disabled="!allProductIds.length" @click="copyAllIds">复制全部 ID</el-button>
          <el-button icon="el-icon-download" :loading="exporting" :disabled="!selectedFile" @click="exportFilteredFile">导出筛选后 Excel</el-button>
        </div>
      </section>

      <el-alert v-if="result.truncated" title="命中结果超过 10000 行，页面只返回前 10000 行；请增加关键词精度后重试。" type="warning" :closable="false" show-icon />

      <section class="result-panel">
        <div class="result-heading">
          <div><h3>筛选结果</h3><p>{{ result.fileName }} · 任一关键词命中即保留</p></div>
          <el-input v-model.trim="resultSearch" clearable prefix-icon="el-icon-search" placeholder="在筛选结果中再次搜索" />
        </div>

        <el-tabs v-if="result.sheets && result.sheets.length" v-model="activeSheetName">
          <el-tab-pane v-for="sheet in result.sheets" :key="sheet.sheetName" :name="sheet.sheetName" :label="`${sheet.sheetName} (${sheet.rows.length})`">
            <el-table :data="displayRows(sheet)" border stripe height="560" empty-text="暂无匹配数据">
              <el-table-column prop="rowNumber" label="原行号" width="78" fixed="left" />
              <el-table-column v-if="sheet.productIdColumnIndex >= 0" label="商品 ID" min-width="145" fixed="left">
                <template slot-scope="scope"><span class="product-id">{{ scope.row.productId || '-' }}</span></template>
              </el-table-column>
              <el-table-column label="命中关键词" min-width="170">
                <template slot-scope="scope"><div class="match-tags"><el-tag v-for="item in scope.row.matchedKeywords" :key="item" size="mini" type="success">{{ item }}</el-tag></div></template>
              </el-table-column>
              <el-table-column
                v-for="(header, columnIndex) in sheet.headers"
                v-if="columnIndex !== sheet.productIdColumnIndex"
                :key="`${sheet.sheetName}-${columnIndex}`"
                :label="header"
                :min-width="columnWidth(header)"
                show-overflow-tooltip
              >
                <template slot-scope="scope">{{ scope.row.values[columnIndex] || '-' }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
        <div v-else class="empty-result"><i class="el-icon-search" /><span>没有找到匹配的商品，请调整关键词后重试</span></div>
      </section>
    </template>
  </div>
</template>

<script>
import { exportFilteredExcel, filterExcel } from '@/api/excelFilter'

export default {
  name: 'ExcelKeywordFilter',
  data() {
    return {
      selectedFile: null,
      keywordText: '',
      loading: false,
      exporting: false,
      result: null,
      activeSheetName: '',
      resultSearch: ''
    }
  },
  computed: {
    keywords() {
      const values = String(this.keywordText || '').split(/[\r\n,，;；]+/).map(item => item.trim()).filter(Boolean)
      return Array.from(new Set(values))
    },
    visibleKeywords() { return this.keywords.slice(0, 12) },
    canFilter() { return !!this.selectedFile && this.keywords.length > 0 && this.keywords.length <= 50 },
    allProductIds() {
      const ids = []
      ;(this.result && this.result.sheets || []).forEach(sheet => (sheet.rows || []).forEach(row => { if (row.productId) ids.push(String(row.productId)) }))
      return Array.from(new Set(ids))
    }
  },
  methods: {
    handleFileChange(file) {
      const raw = file && file.raw
      if (!raw) return
      if (!/\.xlsx?$/i.test(raw.name || '')) {
        this.$message.error('仅支持 .xls 或 .xlsx 文件')
        this.$refs.upload.clearFiles()
        this.selectedFile = null
        return
      }
      if (raw.size > 20 * 1024 * 1024) {
        this.$message.error('Excel 文件不能超过 20MB')
        this.$refs.upload.clearFiles()
        this.selectedFile = null
        return
      }
      this.selectedFile = raw
      this.result = null
    },
    handleFileRemove() { this.selectedFile = null; this.result = null },
    handleFileExceed(files) {
      this.$refs.upload.clearFiles()
      const raw = files && files[0]
      if (raw) {
        raw.uid = Date.now()
        this.$nextTick(() => this.$refs.upload.handleStart(raw))
      }
    },
    removeKeyword(keyword) { this.keywordText = this.keywords.filter(item => item !== keyword).join('\n') },
    async runFilter() {
      if (!this.selectedFile) return this.$message.warning('请先选择 Excel 文件')
      if (!this.keywords.length) return this.$message.warning('请至少输入一个关键词')
      if (this.keywords.length > 50) return this.$message.warning('一次最多输入 50 个关键词')
      this.loading = true
      try {
        const response = await filterExcel(this.selectedFile, this.keywords)
        this.result = response.data || { sheets: [] }
        this.activeSheetName = this.result.sheets && this.result.sheets.length ? this.result.sheets[0].sheetName : ''
        this.resultSearch = ''
        if (!this.result.matchedRows) this.$message.info('没有找到匹配的商品')
      } finally {
        this.loading = false
      }
    },
    reset() {
      this.$refs.upload && this.$refs.upload.clearFiles()
      this.selectedFile = null
      this.keywordText = ''
      this.result = null
      this.activeSheetName = ''
      this.resultSearch = ''
    },
    displayRows(sheet) {
      const keyword = String(this.resultSearch || '').trim().toLowerCase()
      if (!keyword) return sheet.rows || []
      return (sheet.rows || []).filter(row => [row.productId, ...(row.matchedKeywords || []), ...(row.values || [])].join(' ').toLowerCase().includes(keyword))
    },
    async copyAllIds() {
      const text = this.allProductIds.join(',')
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text)
        else this.fallbackCopy(text)
        this.$message.success(`已复制 ${this.allProductIds.length} 个商品 ID`)
      } catch (error) {
        this.fallbackCopy(text)
        this.$message.success(`已复制 ${this.allProductIds.length} 个商品 ID`)
      }
    },
    fallbackCopy(text) {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    },
    async exportFilteredFile() {
      if (!this.selectedFile || !this.keywords.length) return
      this.exporting = true
      try {
        const exported = await exportFilteredExcel(this.selectedFile, this.keywords)
        const originalName = (this.result && this.result.fileName) || this.selectedFile.name || '筛选结果.xlsx'
        const matched = originalName.match(/^(.*?)(\.(?:xlsx|xls))$/i)
        const fallbackName = matched ? `${matched[1]}-筛选结果${matched[2]}` : `${originalName}-筛选结果.xlsx`
        const downloadName = exported.fileName || fallbackName
        const url = URL.createObjectURL(exported.blob)
        const link = document.createElement('a')
        link.href = url
        link.download = downloadName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
        this.$message.success(`已导出 ${downloadName}`)
      } catch (error) {
        this.$message.error(error && error.message ? error.message : 'Excel 导出失败，请稍后重试')
      } finally {
        this.exporting = false
      }
    },
    columnWidth(header) { return /描述|description|名称|name|标题/i.test(header) ? 280 : 150 }
  }
}
</script>

<style scoped>
.excel-filter-page { padding:22px; color:#273849; }.page-heading { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:18px; }.page-heading h2 { margin:0 0 8px; font-size:22px; }.page-heading p,.result-heading p { margin:0; color:#8492a6; font-size:13px; }.filter-panel,.result-panel { padding:20px; background:#fff; border:1px solid #e5eaf0; border-radius:8px; box-shadow:0 2px 10px rgba(42,63,84,.04); }.filter-panel { display:grid; grid-template-columns:360px minmax(360px,1fr) 180px; gap:22px; align-items:start; }.field-title { margin-bottom:10px; color:#273849; font-size:14px; font-weight:600; }.upload-column /deep/ .el-upload,.upload-column /deep/ .el-upload-dragger { width:100%; }.upload-column /deep/ .el-upload-dragger { height:148px; }.upload-column /deep/ .el-icon-upload { margin:26px 0 8px; }.keyword-preview { display:flex; flex-wrap:wrap; gap:6px; align-items:center; min-height:26px; margin-top:10px; color:#8492a6; font-size:12px; }.action-column { display:flex; flex-direction:column; gap:10px; padding-top:28px; }.action-column .el-button { width:100%; margin-left:0; }.action-column p { margin:4px 0 0; color:#909399; font-size:12px; line-height:19px; }.summary-row { display:flex; gap:12px; align-items:stretch; margin:16px 0; }.summary-card { min-width:130px; padding:13px 16px; background:#fff; border:1px solid #e5eaf0; border-radius:7px; }.summary-card span { display:block; color:#8492a6; font-size:12px; }.summary-card strong { display:block; margin-top:6px; font-size:23px; }.summary-card--primary { background:#f2f8ff; border-color:#cfe5fb; }.summary-card--primary strong { color:#1681dc; }.summary-actions { display:flex; gap:10px; align-items:center; margin-left:auto; }.el-alert { margin-bottom:16px; }.result-heading { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px; }.result-heading h3 { margin:0 0 6px; font-size:16px; }.result-heading .el-input { width:280px; }.product-id { color:#1677d2; font-family:Consolas,monospace; font-weight:600; }.match-tags { display:flex; flex-wrap:wrap; gap:4px; }.empty-result { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:280px; color:#a1abb8; }.empty-result i { margin-bottom:12px; font-size:46px; }.el-table { font-size:13px; }@media(max-width:1100px){.filter-panel{grid-template-columns:1fr 1fr}.action-column{grid-column:1/-1;flex-direction:row;padding-top:0}.action-column .el-button{width:auto}.action-column p{margin-left:6px}.summary-row{flex-wrap:wrap}.summary-actions{width:100%;margin-left:0}}@media(max-width:720px){.excel-filter-page{padding:14px}.filter-panel{grid-template-columns:1fr}.action-column{display:flex;flex-direction:column}.summary-card{flex:1;min-width:120px}.result-heading{display:block}.result-heading .el-input{width:100%;margin-top:12px}}
</style>
