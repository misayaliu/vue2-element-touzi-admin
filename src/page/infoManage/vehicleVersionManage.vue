<template>
  <div class="vehicle-version-page">
    <div class="page-heading">
      <div>
        <h2>车辆版本管理</h2>
        <p>维护海外车型与中国对应车型，并为每个商品 SKU 配置适配范围，供客服确认使用。</p>
      </div>
      <div v-if="activeTab === 'versions'" class="heading-actions"><el-button icon="el-icon-view" :loading="initializing" @click="openInitializationPreview">待审核映射</el-button><el-button type="primary" icon="el-icon-plus" @click="openVersionDialog()">新增版本</el-button></div>
      <div v-else class="heading-actions"><el-button icon="el-icon-magic-stick" @click="openMappingReview">批量匹配审核</el-button><el-button type="primary" icon="el-icon-plus" @click="openProductDialog()">新增 SKU</el-button></div>
    </div>

    <el-tabs v-model="activeTab" @tab-click="handleTabChange">
      <el-tab-pane label="车型对应关系" name="versions">
        <div class="section-tip">按国家、年款和版本维护海外车型与中国车型的对应关系；停用后保留历史 SKU 关联，但不能再被新商品选择。</div>
        <div class="filter-bar">
          <el-input v-model.trim="versionFilters.keyword" clearable placeholder="搜索海外车型或中国对应车型" prefix-icon="el-icon-search" @keyup.enter.native="searchVersions" @clear="searchVersions" />
          <el-select v-model="versionFilters.country" clearable filterable placeholder="国家" @change="searchVersions"><el-option v-for="item in countryOptions" :key="item" :label="item" :value="item"><span class="option-flag fi" :class="countryFlagClass(item)" /><span>{{ item }}</span></el-option></el-select>
          <el-select v-model="versionFilters.enabled" clearable placeholder="状态" @change="searchVersions"><el-option label="启用" :value="1" /><el-option label="已停用" :value="0" /></el-select>
          <el-button icon="el-icon-refresh" @click="loadVersions">刷新</el-button>
        </div>
        <el-table v-loading="versionLoading" :data="displayedVersionRecords" border class="version-table">
          <el-table-column label="市场" width="105"><template slot-scope="scope"><span class="country-tag" :class="countryClass(scope.row.country)">{{ scope.row.country }} <span class="flag-icon fi" :class="countryFlagClass(scope.row.country)" /></span></template></el-table-column>
          <el-table-column label="海外车型" min-width="220"><template slot-scope="scope"><strong>{{ scope.row.overseasBrand }} {{ scope.row.overseasModel }}</strong><small>{{ scope.row.overseasYear }} {{ scope.row.overseasVersion }}</small><el-tag v-if="scope.row._groupCount > 1" class="folded-variant-tag" size="mini" type="info">已折叠 {{ scope.row._groupCount }} 个小版本</el-tag></template></el-table-column>
          <el-table-column label="中国对应" min-width="240"><template slot-scope="scope"><strong>{{ scope.row.chinaBrand }} {{ scope.row.chinaModel }}</strong><small>{{ chinaMappingVersion(scope.row) }}</small></template></el-table-column>
          <el-table-column label="适配说明" min-width="250" show-overflow-tooltip><template slot-scope="scope">{{ scope.row.compatibilityNotes || '-' }}</template></el-table-column>
          <el-table-column label="资料" width="68"><template slot-scope="scope"><a v-if="scope.row.referenceUrl" :href="scope.row.referenceUrl" target="_blank" rel="noopener noreferrer">查看</a><span v-else class="muted">-</span></template></el-table-column>
          <el-table-column label="状态" width="76"><template slot-scope="scope"><el-tag size="mini" :type="scope.row.enabled ? 'success' : 'info'">{{ scope.row.enabled ? '启用' : '停用' }}</el-tag></template></el-table-column>
          <el-table-column label="操作" width="145" fixed="right"><template slot-scope="scope"><el-button v-if="scope.row._groupCount > 1" type="text" size="small" @click="openVersionGroup(scope.row)">维护小版本</el-button><template v-else><el-button type="text" size="small" @click="openVersionDialog(scope.row)">编辑</el-button><el-button v-if="scope.row.enabled" type="text" size="small" class="danger-action" @click="disableVersion(scope.row)">停用</el-button></template></template></el-table-column>
        </el-table>
        <el-pagination class="pagination" background layout="total, prev, pager, next" :current-page="versionPagination.pageNum" :page-size="versionPagination.pageSize" :total="versionPagination.total" @current-change="changeVersionPage" />
      </el-tab-pane>

      <el-tab-pane label="商品 SKU 管理" name="products">
        <div class="section-tip">认领商品会自动进入列表；也可以手工新增 SKU。一个 SKU 可关联多个国家、年款和车型版本。</div>
        <div class="filter-bar">
          <el-input v-model.trim="productFilters.keyword" clearable placeholder="搜索 SKU、商品简介或备注" prefix-icon="el-icon-search" @keyup.enter.native="searchProducts" @clear="searchProducts" />
          <el-select v-model="productFilters.enabled" clearable placeholder="状态" @change="searchProducts"><el-option label="启用" :value="1" /><el-option label="已停用" :value="0" /></el-select>
          <el-button icon="el-icon-refresh" @click="loadProducts">刷新</el-button>
        </div>
        <el-table v-loading="productLoading" :data="productRecords" border class="product-table">
          <el-table-column label="来源" width="84"><template slot-scope="scope"><el-tag size="mini" :type="scope.row.entrySource === 'MANUAL' ? 'warning' : 'info'">{{ scope.row.entrySource === 'MANUAL' ? '手工' : '自动' }}</el-tag></template></el-table-column>
          <el-table-column prop="skuDesc" label="SKU" min-width="160" show-overflow-tooltip />
          <el-table-column label="商品简介 / 备注" min-width="240"><template slot-scope="scope"><strong>{{ scope.row.introduction || '-' }}</strong><small class="sku-note">{{ scope.row.content || '暂无备注' }}</small></template></el-table-column>
          <el-table-column label="对应车型" min-width="360"><template slot-scope="scope"><div v-if="scope.row.vehicleVersions && scope.row.vehicleVersions.length" class="fitment-tags"><el-tooltip v-for="item in scope.row.vehicleVersions" :key="item.id" effect="dark" :content="vehicleLabel(item)" placement="top"><el-tag size="mini" :type="item.enabled ? 'success' : 'info'" :class="{ 'disabled-fitment': !item.enabled }">{{ item.country }} <span class="inline-flag fi" :class="countryFlagClass(item.country)" /> · {{ item.overseasModel }} {{ item.overseasYear }}</el-tag></el-tooltip></div><span v-else class="muted">未配置</span></template></el-table-column>
          <el-table-column label="价格 / 成本" width="135"><template slot-scope="scope">{{ money(scope.row.price) }} / {{ money(scope.row.cost) }}</template></el-table-column>
          <el-table-column label="状态" width="76"><template slot-scope="scope"><el-tag size="mini" :type="scope.row.enable ? 'success' : 'info'">{{ scope.row.enable ? '启用' : '停用' }}</el-tag></template></el-table-column>
          <el-table-column label="操作" width="170" fixed="right"><template slot-scope="scope"><el-button type="text" size="small" @click="openProductDialog(scope.row)">维护</el-button><el-button type="text" size="small" @click="toggleProduct(scope.row)">{{ scope.row.enable ? '停用' : '启用' }}</el-button></template></el-table-column>
        </el-table>
        <el-pagination class="pagination" background layout="total, prev, pager, next" :current-page="productPagination.pageNum" :page-size="productPagination.pageSize" :total="productPagination.total" @current-change="changeProductPage" />
      </el-tab-pane>
    </el-tabs>

    <el-dialog :title="versionForm.id ? '编辑车辆版本' : '新增车辆版本'" :visible.sync="versionDialogVisible" width="680px" :close-on-click-modal="false">
      <el-form ref="versionForm" :model="versionForm" :rules="versionRules" label-width="110px">
        <div class="form-grid">
          <el-form-item label="国家" prop="country"><el-select v-model="versionForm.country" filterable allow-create default-first-option placeholder="如 TH"><el-option v-for="item in countryOptions" :key="item" :label="item" :value="item"><span class="option-flag fi" :class="countryFlagClass(item)" /><span>{{ item }}</span></el-option></el-select></el-form-item>
          <el-form-item label="海外年款" prop="overseasYear"><el-input v-model.trim="versionForm.overseasYear" placeholder="如 2025" /></el-form-item>
          <el-form-item label="海外品牌"><el-input v-model.trim="versionForm.overseasBrand" placeholder="如 BYD" /></el-form-item>
          <el-form-item label="海外车型" prop="overseasModel"><el-input v-model.trim="versionForm.overseasModel" placeholder="如 ATTO 2" /></el-form-item>
          <el-form-item label="海外版本"><el-input v-model.trim="versionForm.overseasVersion" placeholder="如 Premium；没有可留空" /></el-form-item>
          <el-form-item label="中国品牌"><el-input v-model.trim="versionForm.chinaBrand" placeholder="如 比亚迪" /></el-form-item>
          <el-form-item label="中国对应车型" prop="chinaModel"><el-input v-model.trim="versionForm.chinaModel" placeholder="如 元 UP" /></el-form-item>
          <el-form-item label="中国年款" prop="chinaYear"><el-input v-model.trim="versionForm.chinaYear" placeholder="如 2025" /></el-form-item>
          <el-form-item label="中国对应版本"><el-input v-model.trim="versionForm.chinaVersion" placeholder="如 第二代智驾版（怀挡版）" /></el-form-item>
          <el-form-item label="映射置信度"><el-select v-model="versionForm.confidenceLevel" clearable placeholder="人工维护可不选"><el-option label="高" value="HIGH" /><el-option label="中" value="MEDIUM" /><el-option label="低" value="LOW" /></el-select></el-form-item>
          <el-form-item label="状态"><el-switch v-model="versionForm.enabled" :active-value="1" :inactive-value="0" active-text="启用" inactive-text="停用" /></el-form-item>
        </div>
        <el-form-item label="图片地址"><el-input v-model.trim="versionForm.imageUrl" placeholder="可选，用于客服或商品适配识别" /></el-form-item>
        <el-form-item label="官方资料"><el-input v-model.trim="versionForm.referenceUrl" placeholder="可选，保留车型官方资料链接供团队复核" /></el-form-item>
        <el-form-item label="全部来源"><el-input v-model="versionForm.sourceUrls" type="textarea" :rows="2" placeholder="每行一个来源地址" /></el-form-item>
        <el-form-item label="适配/识别说明"><el-input v-model="versionForm.compatibilityNotes" type="textarea" :rows="4" maxlength="2000" show-word-limit placeholder="例：中控台水晶挡把对应 2024 款；方向盘右侧怀挡对应 2025 智驾版。" /></el-form-item>
      </el-form>
      <div slot="footer"><el-button @click="versionDialogVisible = false">取消</el-button><el-button type="primary" :loading="versionSaving" @click="saveVersion">保存</el-button></div>
    </el-dialog>

    <el-dialog :title="versionGroupTitle" :visible.sync="versionGroupDialogVisible" width="920px">
      <el-alert title="这些小版本的车身/内饰代际及中国对应完全一致，主列表已合并显示；需要时仍可在这里逐条维护。" type="info" :closable="false" show-icon />
      <el-table :data="versionGroupItems" border>
        <el-table-column prop="overseasVersion" label="海外小版本" min-width="190" />
        <el-table-column label="中国对应" min-width="250"><template slot-scope="scope">{{ scope.row.chinaBrand }} {{ scope.row.chinaModel }} · {{ chinaMappingVersion(scope.row) }}</template></el-table-column>
        <el-table-column prop="compatibilityNotes" label="适配说明" min-width="260" show-overflow-tooltip />
        <el-table-column label="状态" width="72"><template slot-scope="scope"><el-tag size="mini" :type="scope.row.enabled ? 'success' : 'info'">{{ scope.row.enabled ? '启用' : '停用' }}</el-tag></template></el-table-column>
        <el-table-column label="操作" width="120"><template slot-scope="scope"><el-button type="text" size="small" @click="editGroupedVersion(scope.row)">编辑</el-button><el-button v-if="scope.row.enabled" type="text" size="small" class="danger-action" @click="disableGroupedVersion(scope.row)">停用</el-button></template></el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog title="车型版本映射初始化（可审核修正）" :visible.sync="initializationDialogVisible" width="1240px" :close-on-click-modal="false">
      <el-alert title="海外年款与版本优先采用当地总代理或授权经销商资料，并用品牌当地官网交叉验证；中国对应为配件适配维度的研究候选，并非官方跨市场声明。只有你勾选并点击“审核入库”后才写正式表。" type="warning" :closable="false" show-icon />
      <el-table ref="candidateTable" :data="initializationCandidates" max-height="520" border class="initialization-table" @selection-change="handleCandidateSelection">
        <el-table-column type="selection" width="46" :selectable="candidateSelectable" />
        <el-table-column label="市场" width="105"><template slot-scope="scope"><span class="country-tag" :class="countryClass(scope.row.country)">{{ scope.row.country }} <span class="flag-icon fi" :class="countryFlagClass(scope.row.country)" /></span></template></el-table-column>
        <el-table-column label="海外车型 / 年款 / 版本" min-width="230"><template slot-scope="scope"><strong>{{ scope.row.overseasBrand || '-' }} {{ scope.row.overseasModel }}</strong><small>{{ scope.row.overseasYear }} · {{ scope.row.overseasVersion }}</small><el-tag v-if="scope.row._groupCount > 1" class="folded-variant-tag" size="mini" type="info">已折叠 {{ scope.row._groupCount }} 个小版本</el-tag></template></el-table-column>
        <el-table-column label="中国对应" min-width="230"><template slot-scope="scope"><strong>{{ scope.row.chinaYear || '待确认' }}款 {{ scope.row.chinaModel }}</strong><small>{{ scope.row.chinaVersion || '-' }}</small></template></el-table-column>
        <el-table-column label="置信度" width="82"><template slot-scope="scope"><el-tag size="mini" :type="confidenceTagType(scope.row.confidenceLevel)">{{ confidenceText(scope.row.confidenceLevel) }}</el-tag></template></el-table-column>
        <el-table-column prop="evidenceSummary" label="判断依据" min-width="300" show-overflow-tooltip />
        <el-table-column label="市场相关订单" width="105"><template slot-scope="scope">{{ scope.row.orderCount }} 条</template></el-table-column>
        <el-table-column label="来源" width="90"><template slot-scope="scope"><div v-for="(url, index) in scope.row.referenceUrls" :key="url"><a :href="url" target="_blank" rel="noopener noreferrer">资料 {{ index + 1 }}</a></div></template></el-table-column>
        <el-table-column label="操作" width="82" fixed="right"><template slot-scope="scope"><el-button type="text" size="small" @click="adoptInitializationCandidate(scope.row)">编辑采用</el-button></template></el-table-column>
      </el-table>
      <p class="initialization-help">初始化包含 BYD、Tesla 及东南亚常见新能源车型；低置信度数据可入库后由团队人工修正。</p>
      <div slot="footer"><span class="candidate-selection">已选择 {{ selectedCandidateGroupCount }} 组</span><el-button @click="initializationDialogVisible = false">关闭</el-button><el-button type="primary" :disabled="!selectedCandidateKeys.length" :loading="candidateImporting" @click="importReviewedCandidates">审核入库</el-button></div>
    </el-dialog>

    <el-dialog :title="productForm.id ? '维护商品 SKU' : '新增手工 SKU'" :visible.sync="productDialogVisible" width="720px" :close-on-click-modal="false">
      <el-form ref="productForm" :model="productForm" :rules="productRules" label-width="105px">
        <el-alert v-if="productForm.id && productForm.entrySource !== 'MANUAL'" title="自动入库 SKU 的货号不能修改，避免影响订单和采购匹配；可维护备注、状态和车型适配。" type="info" :closable="false" show-icon />
        <el-form-item label="SKU" prop="skuDesc"><el-input v-model.trim="productForm.skuDesc" :disabled="productForm.id && productForm.entrySource !== 'MANUAL'" placeholder="请输入内部商品 SKU" /></el-form-item>
        <el-form-item label="商品简介"><el-input v-model.trim="productForm.introduction" maxlength="500" show-word-limit placeholder="用于识别商品用途" /></el-form-item>
        <el-form-item label="SKU 备注"><el-input v-model="productForm.content" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="如材质、适配注意事项或人工补充说明" /></el-form-item>
        <el-form-item label="对应车型"><el-select v-model="productForm.vehicleVersionIds" multiple filterable collapse-tags placeholder="可选择多个启用车型版本" class="full-width"><el-option v-for="item in vehicleOptions" :key="item.id" :label="vehicleLabel(item)" :value="item.id" :disabled="!item.enabled && productForm.vehicleVersionIds.indexOf(item.id) === -1" /></el-select><div class="form-help">已停用车型仅用于保留历史关联，不能新增选择。</div></el-form-item>
        <el-form-item label="状态"><el-switch v-model="productForm.enable" :active-value="1" :inactive-value="0" active-text="启用" inactive-text="停用" /></el-form-item>
      </el-form>
      <div slot="footer"><el-button @click="productDialogVisible = false">取消</el-button><el-button type="primary" :loading="productSaving" @click="saveProduct">保存</el-button></div>
    </el-dialog>

    <el-dialog title="SKU 车型批量匹配审核" :visible.sync="mappingDialogVisible" width="1180px" :close-on-click-modal="false">
      <el-alert title="系统只根据 SKU、商品简介和备注识别车型名称，不会自动入库。请勾选确认后再采用；年款和具体版本仍需人工复核。" type="warning" :closable="false" show-icon />
      <div class="filter-bar"><el-input v-model.trim="mappingKeyword" clearable placeholder="筛选未配置的 SKU" prefix-icon="el-icon-search" @keyup.enter.native="searchMappingCandidates" @clear="searchMappingCandidates" /><el-button icon="el-icon-refresh" @click="loadMappingCandidates">刷新</el-button></div>
      <el-table ref="mappingCandidateTable" v-loading="mappingLoading" :data="mappingCandidates" max-height="520" border @selection-change="handleMappingSelection">
        <el-table-column type="selection" width="46" :selectable="mappingCandidateSelectable" />
        <el-table-column prop="skuDesc" label="SKU" min-width="175" show-overflow-tooltip />
        <el-table-column label="商品说明" min-width="190"><template slot-scope="scope"><strong>{{ scope.row.introduction || '-' }}</strong><small>{{ scope.row.content || '暂无备注' }}</small></template></el-table-column>
        <el-table-column label="建议车型" min-width="400"><template slot-scope="scope"><div v-if="scope.row.suggestedVehicleVersions && scope.row.suggestedVehicleVersions.length" class="fitment-tags"><el-tooltip v-for="item in scope.row.suggestedVehicleVersions" :key="item.id" :content="vehicleLabel(item)" placement="top"><el-tag size="mini" type="success">{{ item.country }} <span class="inline-flag fi" :class="countryFlagClass(item.country)" /> · {{ item.overseasModel }} {{ item.overseasYear }}</el-tag></el-tooltip></div><span v-else class="muted">未识别，需人工维护</span></template></el-table-column>
        <el-table-column label="置信度" width="78"><template slot-scope="scope"><el-tag size="mini" :type="confidenceTagType(scope.row.confidenceLevel)">{{ confidenceText(scope.row.confidenceLevel) }}</el-tag></template></el-table-column>
        <el-table-column prop="matchReason" label="匹配依据" min-width="260" show-overflow-tooltip />
      </el-table>
      <el-pagination class="pagination" background layout="total, prev, pager, next" :current-page="mappingPagination.pageNum" :page-size="mappingPagination.pageSize" :total="mappingPagination.total" @current-change="changeMappingPage" />
      <div slot="footer"><span class="candidate-selection">已选择 {{ selectedMappingCandidates.length }} 个 SKU</span><el-button @click="mappingDialogVisible = false">关闭</el-button><el-button type="primary" :disabled="!selectedMappingCandidates.length" :loading="mappingApplying" @click="applySelectedMappings">确认采用</el-button></div>
    </el-dialog>
  </div>
</template>

<script>
import { createVehicleVersion, disableVehicleVersion, getVehicleVersionInitializationPreview, getVehicleVersions, importReviewedVehicleVersions, updateVehicleVersion } from '@/api/vehicleVersion'
import { applyVehicleProductMappingCandidates, createVehicleProduct, getVehicleProductMappingCandidates, getVehicleProducts, updateVehicleProduct, updateVehicleProductStatus } from '@/api/vehicleProduct'

const blankVersionForm = () => ({ id: null, country: '', overseasBrand: 'BYD', overseasModel: '', overseasYear: '', overseasVersion: '', chinaBrand: '比亚迪', chinaModel: '', chinaYear: '', chinaVersion: '', imageUrl: '', referenceUrl: '', sourceUrls: '', confidenceLevel: '', compatibilityNotes: '', enabled: 1 })
const blankProductForm = () => ({ id: null, skuDesc: '', introduction: '', content: '', enable: 1, entrySource: 'MANUAL', vehicleVersionIds: [] })

export default {
  name: 'VehicleVersionManage',
  computed: {
    displayedVersionRecords() { return this.groupEquivalentVersions(this.versionRecords) }
  },
  data() {
    return {
      activeTab: 'versions', countryOptions: ['MY', 'SG', 'TH', 'PH', 'VN', 'ID', 'BR', 'MX'],
      versionLoading: false, versionSaving: false, versionDialogVisible: false, versionGroupDialogVisible: false, versionGroupTitle: '', versionGroupItems: [], versionRecords: [], versionForm: blankVersionForm(), initializing: false, initializationDialogVisible: false, initializationCandidates: [], selectedCandidateKeys: [], selectedCandidateGroupCount: 0, candidateImporting: false,
      versionFilters: { keyword: '', country: '', enabled: 1 }, versionPagination: { pageNum: 1, pageSize: 100, total: 0 },
      productLoading: false, productSaving: false, productDialogVisible: false, productRecords: [], productForm: blankProductForm(), vehicleOptions: [],
      productFilters: { keyword: '', enabled: 1 }, productPagination: { pageNum: 1, pageSize: 20, total: 0 },
      mappingDialogVisible: false, mappingLoading: false, mappingApplying: false, mappingKeyword: '', mappingCandidates: [], selectedMappingCandidates: [], mappingPagination: { pageNum: 1, pageSize: 20, total: 0 },
      versionRules: { country: [{ required: true, message: '请选择国家', trigger: 'change' }], overseasModel: [{ required: true, message: '请输入海外车型', trigger: 'blur' }], overseasYear: [{ required: true, message: '请输入海外年款', trigger: 'blur' }], overseasVersion: [{ required: true, message: '请输入海外版本', trigger: 'blur' }], chinaModel: [{ required: true, message: '请输入中国对应车型', trigger: 'blur' }], chinaYear: [{ required: true, message: '请输入中国年款', trigger: 'blur' }] },
      productRules: { skuDesc: [{ required: true, message: '请输入 SKU', trigger: 'blur' }] }
    }
  },
  created() { this.loadVersions() },
  methods: {
    handleTabChange(tab) { if (tab.name === 'products') { this.loadProducts(); this.loadVehicleOptions() } },
    async loadVersions() { this.versionLoading = true; try { const res = await getVehicleVersions(Object.assign({}, this.versionFilters, this.versionPagination)); const page = res.data || {}; this.versionRecords = (page.records || []).slice().sort((a, b) => this.versionSortKey(a).localeCompare(this.versionSortKey(b), 'zh-CN')); this.versionPagination.total = Number(page.total || 0) } finally { this.versionLoading = false } },
    searchVersions() { this.versionPagination.pageNum = 1; this.loadVersions() },
    changeVersionPage(page) { this.versionPagination.pageNum = page; this.loadVersions() },
    openVersionDialog(row) { this.versionForm = Object.assign(blankVersionForm(), row || {}); this.versionDialogVisible = true; this.$nextTick(() => this.$refs.versionForm && this.$refs.versionForm.clearValidate()) },
    async openInitializationPreview() { this.initializing = true; try { const res = await getVehicleVersionInitializationPreview(); this.initializationCandidates = this.groupEquivalentCandidates(res.data || []); this.selectedCandidateKeys = []; this.selectedCandidateGroupCount = 0; this.initializationDialogVisible = true; if (!this.initializationCandidates.length) this.$message.info('暂无待审核映射') } finally { this.initializing = false } },
    candidateSelectable(row) { return !!row.importable },
    handleCandidateSelection(rows) { this.selectedCandidateGroupCount = (rows || []).length; this.selectedCandidateKeys = Array.from(new Set((rows || []).reduce((keys, item) => keys.concat(item._candidateKeys || [item.candidateKey]), []))) },
    confidenceText(value) { return value === 'HIGH' ? '高' : value === 'MEDIUM' ? '中' : value === 'NONE' ? '无' : '低' },
    confidenceTagType(value) { return value === 'HIGH' ? 'success' : value === 'MEDIUM' ? 'warning' : 'danger' },
    async importReviewedCandidates() { this.candidateImporting = true; try { const res = await importReviewedVehicleVersions(this.selectedCandidateKeys); const result = res.data || {}; this.$message.success(`审核入库完成：新增 ${Number(result.created || 0)} 条，已存在 ${Number(result.existing || 0)} 条`); this.initializationDialogVisible = false; this.versionPagination.pageNum = 1; await this.loadVersions(); await this.loadVehicleOptions() } finally { this.candidateImporting = false } },
    adoptInitializationCandidate(candidate) { this.versionForm = Object.assign(blankVersionForm(), candidate, { id: null, enabled: 1, sourceUrls: (candidate.referenceUrls || []).join('\n') }); this.initializationDialogVisible = false; this.versionDialogVisible = true; this.$nextTick(() => this.$refs.versionForm && this.$refs.versionForm.clearValidate()) },
    saveVersion() { this.$refs.versionForm.validate(async valid => { if (!valid) return; this.versionSaving = true; try { this.versionForm.id ? await updateVehicleVersion(this.versionForm.id, this.versionForm) : await createVehicleVersion(this.versionForm); this.$message.success('保存成功'); this.versionDialogVisible = false; this.loadVersions(); this.loadVehicleOptions() } finally { this.versionSaving = false } }) },
    disableVersion(row) { this.$confirm(`停用 ${row.country} · ${row.overseasModel} ${row.overseasYear}？已关联 SKU 会保留历史记录。`, '确认停用', { type: 'warning' }).then(async () => { await disableVehicleVersion(row.id); this.$message.success('已停用'); this.loadVersions(); this.loadVehicleOptions() }).catch(() => {}) },
    openVersionGroup(row) { this.versionGroupItems = (row._groupItems || []).slice(); this.versionGroupTitle = `${row.country} · ${row.overseasBrand || ''} ${row.overseasModel} ${row.overseasYear} 小版本`; this.versionGroupDialogVisible = true },
    editGroupedVersion(row) { this.versionGroupDialogVisible = false; this.openVersionDialog(row) },
    disableGroupedVersion(row) { this.versionGroupDialogVisible = false; this.disableVersion(row) },
    async loadProducts() { this.productLoading = true; try { const res = await getVehicleProducts(Object.assign({}, this.productFilters, this.productPagination)); const page = res.data || {}; this.productRecords = page.records || []; this.productPagination.total = Number(page.total || 0) } finally { this.productLoading = false } },
    searchProducts() { this.productPagination.pageNum = 1; this.loadProducts() },
    changeProductPage(page) { this.productPagination.pageNum = page; this.loadProducts() },
    async loadVehicleOptions(extraVersions) { const res = await getVehicleVersions({ enabled: 1, pageNum: 1, pageSize: 100 }); const base = (res.data && res.data.records) || []; const known = {}; base.forEach(item => { known[item.id] = item }); (extraVersions || []).forEach(item => { if (item && item.id) known[item.id] = item }); this.vehicleOptions = Object.keys(known).map(id => known[id]).sort((a, b) => this.vehicleLabel(a).localeCompare(this.vehicleLabel(b))) },
    async openProductDialog(row) { this.productForm = Object.assign(blankProductForm(), row || {}); this.productForm.vehicleVersionIds = (row && row.vehicleVersionIds ? row.vehicleVersionIds : []).slice(); await this.loadVehicleOptions(row && row.vehicleVersions); this.productDialogVisible = true; this.$nextTick(() => this.$refs.productForm && this.$refs.productForm.clearValidate()) },
    saveProduct() { this.$refs.productForm.validate(async valid => { if (!valid) return; this.productSaving = true; try { const payload = { skuDesc: this.productForm.skuDesc, introduction: this.productForm.introduction, content: this.productForm.content, enable: this.productForm.enable, vehicleVersionIds: this.productForm.vehicleVersionIds }; this.productForm.id ? await updateVehicleProduct(this.productForm.id, payload) : await createVehicleProduct(payload); this.$message.success('保存成功'); this.productDialogVisible = false; this.loadProducts() } finally { this.productSaving = false } }) },
    toggleProduct(row) { const next = row.enable ? 0 : 1; this.$confirm(`${next ? '启用' : '停用'} SKU ${row.skuDesc}？`, '确认操作', { type: 'warning' }).then(async () => { await updateVehicleProductStatus(row.id, next); this.$message.success(next ? '已启用' : '已停用'); this.loadProducts() }).catch(() => {}) },
    openMappingReview() { this.mappingPagination.pageNum = 1; this.selectedMappingCandidates = []; this.mappingDialogVisible = true; this.loadMappingCandidates() },
    async loadMappingCandidates() { this.mappingLoading = true; try { const res = await getVehicleProductMappingCandidates({ keyword: this.mappingKeyword || undefined, pageNum: this.mappingPagination.pageNum, pageSize: this.mappingPagination.pageSize }); const page = res.data || {}; this.mappingCandidates = page.records || []; this.mappingPagination.total = Number(page.total || 0); this.selectedMappingCandidates = [] } finally { this.mappingLoading = false } },
    searchMappingCandidates() { this.mappingPagination.pageNum = 1; this.loadMappingCandidates() },
    changeMappingPage(page) { this.mappingPagination.pageNum = page; this.loadMappingCandidates() },
    mappingCandidateSelectable(row) { return !!(row.suggestedVehicleVersionIds && row.suggestedVehicleVersionIds.length) },
    handleMappingSelection(rows) { this.selectedMappingCandidates = rows || [] },
    async applySelectedMappings() { this.mappingApplying = true; try { const items = this.selectedMappingCandidates.map(item => ({ skuManageId: item.skuManageId, vehicleVersionIds: item.suggestedVehicleVersionIds })); const res = await applyVehicleProductMappingCandidates({ items }); this.$message.success(`已采用 ${Number(res.data || 0)} 个 SKU 的车型关系`); await this.loadMappingCandidates(); await this.loadProducts() } finally { this.mappingApplying = false } },
    chinaSeriesKey(item) { return `${item.chinaBrand || ''}|${item.chinaModel || ''}` },
    versionSortKey(item) { return `${this.chinaSeriesKey(item)}|${item.chinaYear || ''}|${item.chinaVersion || ''}|${item.country || ''}|${item.overseasModel || ''}|${item.overseasYear || ''}|${item.overseasVersion || ''}` },
    chinaMappingVersion(row) { return [row.chinaYear ? `${row.chinaYear}款` : '', row.chinaVersion].filter(Boolean).join(' · ') || '-' },
    equivalentVersionKey(item) { return [item.country, item.overseasBrand, item.overseasModel, item.overseasYear, item.chinaBrand, item.chinaModel, item.chinaYear, item.chinaVersion, item.enabled].map(value => value || '').join('|') },
    groupEquivalentVersions(items) { const groups = new Map(); (items || []).forEach(item => { const key = this.equivalentVersionKey(item); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item) }); return Array.from(groups.values()).map(group => { const versions = Array.from(new Set(group.map(item => item.overseasVersion).filter(Boolean))); return Object.assign({}, group[0], { overseasVersion: versions.join(' / ') || '-', _groupCount: group.length, _groupItems: group }) }) },
    groupEquivalentCandidates(items) { const groups = new Map(); (items || []).forEach(item => { const key = this.equivalentVersionKey(item); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item) }); return Array.from(groups.values()).map(group => { const versions = Array.from(new Set(group.map(item => item.overseasVersion).filter(Boolean))); const urls = Array.from(new Set(group.reduce((all, item) => all.concat(item.referenceUrls || []), []))); const evidence = Array.from(new Set(group.map(item => item.evidenceSummary).filter(Boolean))); const confidenceRank = { LOW: 1, NONE: 1, MEDIUM: 2, HIGH: 3 }; const confidence = group.reduce((lowest, item) => !lowest || (confidenceRank[item.confidenceLevel] || 1) < (confidenceRank[lowest] || 1) ? item.confidenceLevel : lowest, ''); return Object.assign({}, group[0], { overseasVersion: versions.join(' / ') || '-', referenceUrls: urls, referenceUrl: urls[0] || null, evidenceSummary: evidence.join('；'), confidenceLevel: confidence, orderCount: Math.max.apply(null, group.map(item => Number(item.orderCount || 0))), importable: group.every(item => item.importable), _groupCount: group.length, _candidateKeys: group.map(item => item.candidateKey) }) }) },
    countryFlagClass(code) { return `fi-${String(code || '').toLowerCase()}` },
    countryClass(code) { return `country-${String(code || '').toLowerCase()}` },
    vehicleLabel(item) { return `${item.country || '-'} · ${[item.overseasBrand, item.overseasModel, item.overseasYear, item.overseasVersion].filter(Boolean).join(' ')} → ${[item.chinaBrand, item.chinaModel, item.chinaYear, item.chinaVersion].filter(Boolean).join(' ')}` },
    money(value) { return value === null || value === undefined || value === '' ? '-' : value }
  }
}
</script>

<style scoped>
.vehicle-version-page { padding: 22px; }.page-heading { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px; }.page-heading h2 { margin:0 0 8px; color:#263544; font-size:21px; }.page-heading p { margin:0; color:#8492a6; font-size:13px; }.heading-actions { display:flex; gap:10px; }.section-tip { margin:0 0 14px; padding:9px 12px; color:#63758a; background:#f5f8fc; border-left:3px solid #409eff; font-size:13px; }.filter-bar { display:flex; gap:10px; margin-bottom:14px; }.filter-bar .el-input { width:290px; }.filter-bar .el-select { width:130px; }.version-table strong,.version-table small,.product-table strong,.product-table small,.initialization-table strong,.initialization-table small,.el-dialog strong,.el-dialog small { display:block; }.version-table strong,.product-table strong,.initialization-table strong,.el-dialog strong { color:#273849; font-size:13px; }.version-table small,.initialization-table small,.el-dialog small { margin-top:5px; color:#8492a6; font-size:12px; }.folded-variant-tag { margin-top:6px; }.missing-year { color:#e6a23c !important; }.sku-note { margin-top:4px; color:#8492a6; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }.fitment-tags { display:flex; flex-wrap:wrap; gap:5px; }.disabled-fitment { opacity:.68; }.muted,.form-help,.initialization-help { color:#909399; font-size:12px; }.form-help { margin-top:7px; line-height:18px; }.initialization-help { margin:12px 0 0; }.candidate-selection { margin-right:16px; color:#606266; }.pagination { margin-top:18px; text-align:right; }.danger-action { color:#e65b55; }.form-grid { display:grid; grid-template-columns:1fr 1fr; column-gap:18px; }.full-width { width:100%; }.el-alert { margin-bottom:16px; }.country-tag{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:12px;font-weight:700;font-size:12px;background:#eef2f7;color:#596779}.country-tag .flag{font-size:15px}.country-cn{background:#fff0f0;color:#c94444}.country-my{background:#fff4e6;color:#b66b10}.country-th{background:#f1edff;color:#6d52bc}.country-sg{background:#fff0f5;color:#bd456d}.country-vn{background:#fff6db;color:#987019}.country-ph{background:#edf5ff;color:#376fa9}.country-id{background:#fff1ee;color:#b85143}.country-br{background:#e9f8ef;color:#278058}.country-mx{background:#eaf8f5;color:#24786b}@media(max-width:760px){.vehicle-version-page{padding:14px}.page-heading{gap:10px}.filter-bar{flex-wrap:wrap}.filter-bar .el-input,.filter-bar .el-select{width:100%}.form-grid{grid-template-columns:1fr}.heading-actions{flex-wrap:wrap}}
.option-flag{margin-right:7px;vertical-align:-1px}.flag-icon{width:18px;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.12)}.inline-flag{width:16px;margin:0 2px;vertical-align:-2px;border-radius:1px;box-shadow:0 0 0 1px rgba(0,0,0,.1)}
</style>
