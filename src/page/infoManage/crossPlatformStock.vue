<template>
  <div class="stock-page">
    <div class="stock-heading">
      <div>
        <h2>跨平台库存</h2>
        <p>TikTok 和 Shopee 共用同一个海外仓库存，不使用捷达库存映射。</p>
      </div>
      <div>
        <el-button icon="el-icon-refresh" @click="loadData">刷新</el-button>
        <el-button type="success" icon="el-icon-search" :loading="scanning" @click="scanCatalog">扫描现有商品</el-button>
        <el-button type="primary" icon="el-icon-plus" @click="openPool()">新建库存池</el-button>
      </div>
    </div>

    <el-alert
      title="建议先关闭自动同步，绑定两边 SKU 后点“同步测试”；两个平台都成功再开启自动同步。"
      type="warning"
      :closable="false"
      show-icon
      class="stock-alert"
    />

    <div class="section-title">
      <div><strong>待配置商品</strong><span class="muted inline-muted">根据现有平台商品的 Seller SKU 自动归组，导入后才会参与共享库存。</span></div>
      <el-tag size="mini">{{ candidates.length }}</el-tag>
    </div>
    <el-table :data="candidates" border size="mini" class="candidate-table" empty-text="没有待配置商品，可点击“扫描现有商品”从平台重新拉取">
      <el-table-column label="商品" min-width="300">
        <template slot-scope="scope">
          <div class="product-cell">
            <el-image v-if="scope.row.imageUrl" :src="scope.row.imageUrl" fit="cover" class="product-image" />
            <div><strong>{{ scope.row.productName || scope.row.sellerSku }}</strong><div class="muted">SKU：{{ scope.row.sellerSku }}</div></div>
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="market" label="国家" width="80" />
      <el-table-column label="已发现平台" width="190">
        <template slot-scope="scope">
          <el-tag v-for="platform in scope.row.platforms" :key="platform" :type="platform === 'TIKTOK' ? 'danger' : 'warning'" size="mini" class="platform-tag">{{ platform }}</el-tag>
          <el-tag v-if="!scope.row.ready" type="info" size="mini">缺另一平台</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="商品绑定" width="95"><template slot-scope="scope">{{ (scope.row.listings || []).length }} 个</template></el-table-column>
      <el-table-column prop="warehouseName" label="识别仓库" min-width="170" />
      <el-table-column label="操作" width="115" fixed="right"><template slot-scope="scope"><el-button type="primary" size="mini" @click="openImport(scope.row)">建立库存池</el-button></template></el-table-column>
    </el-table>

    <div class="section-title pool-title"><strong>已建立库存池</strong><el-tag size="mini">{{ pools.length }}</el-tag></div>

    <el-table v-loading="loading" :data="pools" border stripe row-key="id" class="stock-table">
      <el-table-column type="expand">
        <template slot-scope="scope">
          <div class="binding-panel">
            <div class="binding-title">
              <strong>SKU 绑定</strong>
              <el-button type="primary" size="mini" icon="el-icon-plus" @click="openBinding(scope.row)">绑定 SKU</el-button>
            </div>
            <el-table :data="scope.row.bindings || []" size="mini" border empty-text="还没有绑定 TikTok / Shopee SKU">
              <el-table-column label="平台" width="95">
                <template slot-scope="binding"><el-tag :type="binding.row.platform === 'TIKTOK' ? 'danger' : 'warning'" size="mini">{{ binding.row.platform }}</el-tag></template>
              </el-table-column>
              <el-table-column prop="accountKey" label="店铺ID" min-width="150" />
              <el-table-column prop="productId" label="Product / Item ID" min-width="170" />
              <el-table-column prop="skuId" label="SKU / Model ID" min-width="170" />
              <el-table-column prop="warehouseId" label="仓库ID" min-width="170" />
              <el-table-column prop="sellerSku" label="Seller SKU" min-width="180" />
              <el-table-column prop="ratio" label="扣减倍数" width="85" />
              <el-table-column label="最后同步" min-width="180">
                <template slot-scope="binding">
                  <el-tag v-if="binding.row.lastSyncStatus" :type="statusType(binding.row.lastSyncStatus)" size="mini">{{ binding.row.lastSyncStatus }}</el-tag>
                  <span v-if="binding.row.lastSyncedStock !== null && binding.row.lastSyncedStock !== undefined"> 库存 {{ binding.row.lastSyncedStock }}</span>
                  <div v-if="binding.row.lastSyncMessage" class="sync-error">{{ binding.row.lastSyncMessage }}</div>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="105" fixed="right">
                <template slot-scope="binding">
                  <el-button type="text" @click="openBinding(scope.row, binding.row)">编辑</el-button>
                  <el-button type="text" class="danger-link" @click="removeBinding(binding.row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="name" label="库存池" min-width="190">
        <template slot-scope="scope"><strong>{{ scope.row.name }}</strong><div class="muted">{{ scope.row.warehouseName || '未填仓库名' }}</div></template>
      </el-table-column>
      <el-table-column prop="market" label="国家" width="80" />
      <el-table-column label="实际库存" width="105"><template slot-scope="scope"><b class="stock-number">{{ scope.row.availableStock }}</b></template></el-table-column>
      <el-table-column prop="safetyStock" label="安全库存" width="100" />
      <el-table-column label="平台可售" width="105"><template slot-scope="scope"><b class="sellable-number">{{ scope.row.sellableStock }}</b></template></el-table-column>
      <el-table-column label="自动同步" width="105">
        <template slot-scope="scope"><el-switch v-model="scope.row.autoSync" :disabled="!scope.row.enabled" @change="toggleAuto(scope.row)" /></template>
      </el-table-column>
      <el-table-column label="状态" min-width="140">
        <template slot-scope="scope">
          <el-tag :type="scope.row.enabled ? 'success' : 'info'" size="mini">{{ scope.row.enabled ? '启用' : '停用' }}</el-tag>
          <el-tag v-if="scope.row.lastSyncStatus" :type="statusType(scope.row.lastSyncStatus)" size="mini">{{ scope.row.lastSyncStatus }}</el-tag>
          <div v-if="scope.row.lastSyncMessage" class="sync-error">{{ scope.row.lastSyncMessage }}</div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="285" fixed="right">
        <template slot-scope="scope">
          <el-button size="mini" @click="openAdjust(scope.row)">调库存</el-button>
          <el-button size="mini" type="success" :loading="syncingId === scope.row.id" @click="syncPool(scope.row)">同步测试</el-button>
          <el-dropdown trigger="click" @command="handleMore($event, scope.row)">
            <el-button size="mini">更多<i class="el-icon-arrow-down el-icon--right" /></el-button>
            <el-dropdown-menu slot="dropdown">
              <el-dropdown-item command="edit">编辑库存池</el-dropdown-item>
              <el-dropdown-item command="ledger">变更记录</el-dropdown-item>
              <el-dropdown-item command="delete" divided class="danger-link">删除库存池</el-dropdown-item>
            </el-dropdown-menu>
          </el-dropdown>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog :title="poolForm.id ? '编辑库存池' : '新建库存池'" :visible.sync="poolVisible" width="540px">
      <el-form label-position="top">
        <el-form-item label="库存池名称"><el-input v-model.trim="poolForm.name" placeholder="例：菲律宾仓-黑色门把手套" /></el-form-item>
        <div class="form-grid">
          <el-form-item label="国家/市场"><el-input v-model.trim="poolForm.market" placeholder="PH" /></el-form-item>
          <el-form-item label="仓库名称"><el-input v-model.trim="poolForm.warehouseName" placeholder="自营菲律宾仓" /></el-form-item>
          <el-form-item label="实际库存"><el-input-number v-model="poolForm.availableStock" :min="0" :max="999999" /></el-form-item>
          <el-form-item label="安全库存"><el-input-number v-model="poolForm.safetyStock" :min="0" :max="999999" /></el-form-item>
        </div>
        <el-form-item><el-checkbox v-model="poolForm.enabled">启用库存池</el-checkbox><el-checkbox v-model="poolForm.autoSync">自动根据订单扣减并推送两边</el-checkbox></el-form-item>
      </el-form>
      <span slot="footer"><el-button @click="poolVisible=false">取消</el-button><el-button type="primary" :loading="saving" @click="submitPool">保存</el-button></span>
    </el-dialog>

    <el-dialog title="建立共享库存池" :visible.sync="importVisible" width="520px">
      <el-form label-position="top">
        <el-form-item label="库存池名称"><el-input v-model.trim="importForm.name" /></el-form-item>
        <div class="form-grid">
          <el-form-item label="国家/市场"><el-input v-model.trim="importForm.market" disabled /></el-form-item>
          <el-form-item label="Seller SKU"><el-input v-model.trim="importForm.sellerSku" disabled /></el-form-item>
          <el-form-item label="当前实际库存"><el-input-number v-model="importForm.availableStock" :min="0" :max="999999" /></el-form-item>
          <el-form-item label="安全库存"><el-input-number v-model="importForm.safetyStock" :min="0" :max="999999" /></el-form-item>
        </div>
        <el-alert title="导入后自动同步仍是关闭状态；确认两边绑定及库存无误后再手动开启。" type="info" :closable="false" show-icon />
      </el-form>
      <span slot="footer"><el-button @click="importVisible=false">取消</el-button><el-button type="primary" :loading="saving" @click="submitImport">导入</el-button></span>
    </el-dialog>

    <el-dialog :title="bindingForm.id ? '编辑 SKU 绑定' : '绑定平台 SKU'" :visible.sync="bindingVisible" width="600px">
      <el-form label-position="top">
        <div class="form-grid">
          <el-form-item label="平台"><el-select v-model="bindingForm.platform" style="width:100%"><el-option label="TikTok" value="TIKTOK" /><el-option label="Shopee" value="SHOPEE" /></el-select></el-form-item>
          <el-form-item label="店铺 ID"><el-input v-model.trim="bindingForm.accountKey" /></el-form-item>
          <el-form-item label="Product / Item ID"><el-input v-model.trim="bindingForm.productId" /></el-form-item>
          <el-form-item label="SKU / Model ID"><el-input v-model.trim="bindingForm.skuId" /></el-form-item>
          <el-form-item label="仓库 ID"><el-input v-model.trim="bindingForm.warehouseId" :placeholder="bindingForm.platform === 'TIKTOK' ? '必填' : '多仓库时填'" /></el-form-item>
          <el-form-item label="Seller SKU（方便人看）"><el-input v-model.trim="bindingForm.sellerSku" /></el-form-item>
          <el-form-item label="商品名称"><el-input v-model.trim="bindingForm.productName" /></el-form-item>
          <el-form-item label="每卖 1 件消耗实际库存"><el-input-number v-model="bindingForm.ratio" :min="1" :max="999" /></el-form-item>
        </div>
        <el-checkbox v-model="bindingForm.enabled">启用该绑定</el-checkbox>
      </el-form>
      <span slot="footer"><el-button @click="bindingVisible=false">取消</el-button><el-button type="primary" :loading="saving" @click="submitBinding">保存</el-button></span>
    </el-dialog>

    <el-dialog title="调整库存" :visible.sync="adjustVisible" width="460px">
      <el-form label-position="top">
        <el-form-item label="增减数量"><el-input-number v-model="adjustForm.delta" :min="-999999" :max="999999" /><div class="muted">正数入库，负数出库</div></el-form-item>
        <el-form-item label="原因"><el-input v-model.trim="adjustForm.reason" placeholder="例：盘点调整 / 新到货" /></el-form-item>
      </el-form>
      <span slot="footer"><el-button @click="adjustVisible=false">取消</el-button><el-button type="primary" :loading="saving" @click="submitAdjust">确认</el-button></span>
    </el-dialog>

    <el-dialog title="库存变更记录" :visible.sync="ledgerVisible" width="850px">
      <el-table :data="ledger" size="mini" border max-height="520">
        <el-table-column prop="createdTime" label="时间" width="165" /><el-table-column prop="eventType" label="类型" width="90" />
        <el-table-column prop="platform" label="平台" width="90" /><el-table-column prop="orderSn" label="订单号" min-width="175" />
        <el-table-column prop="changeQuantity" label="变化" width="75" /><el-table-column prop="balanceAfter" label="余额" width="75" />
        <el-table-column prop="remark" label="备注" min-width="130" />
      </el-table>
    </el-dialog>
  </div>
</template>

<script>
import { adjustStockPool, deleteStockBinding, deleteStockPool, getStockCandidates, getStockLedger, getStockPools, importStockCandidate, saveStockBinding, saveStockPool, syncProductCatalog, syncStockPool } from '@/api/crossPlatformStock'

const newPool = () => ({ id: null, name: '', market: '', warehouseName: '', availableStock: 0, safetyStock: 0, enabled: true, autoSync: false })
const newBinding = () => ({ id: null, poolId: null, platform: 'TIKTOK', accountKey: '', productId: '', skuId: '', warehouseId: '', sellerSku: '', productName: '', ratio: 1, enabled: true })

export default {
  name: 'CrossPlatformStock',
  data() { return { loading: false, saving: false, scanning: false, syncingId: null, pools: [], candidates: [], poolVisible: false, importVisible: false, bindingVisible: false, adjustVisible: false, ledgerVisible: false, poolForm: newPool(), importForm: { name: '', market: '', sellerSku: '', warehouseName: '', availableStock: 0, safetyStock: 0 }, bindingForm: newBinding(), adjustForm: { poolId: null, delta: 0, reason: '' }, ledger: [] } },
  created() { this.loadData() },
  methods: {
    async loadData() { this.loading = true; try { const results = await Promise.all([getStockPools(), getStockCandidates()]); this.pools = results[0].data || []; this.candidates = results[1].data || [] } catch (e) { this.$message.error('跨平台库存数据加载失败') } finally { this.loading = false } },
    async scanCatalog() { this.scanning = true; try { const res = await syncProductCatalog(); const result = res.data || {}; await this.loadData(); if (result.failureCount) this.$message.warning(`扫描完成，成功店铺 ${Math.max(0, (result.accountCount || 0) - result.failureCount)}，失败 ${result.failureCount}`); else this.$message.success(`已扫描 ${result.listingCount || 0} 个平台商品`) } catch (e) {} finally { this.scanning = false } },
    openImport(row) { this.importForm = { name: row.productName || row.sellerSku, market: row.market, sellerSku: row.sellerSku, warehouseName: row.warehouseName || '', availableStock: 0, safetyStock: 0 }; this.importVisible = true },
    async submitImport() { this.saving = true; try { await importStockCandidate(this.importForm); this.importVisible = false; await this.loadData(); this.$message.success('库存池已建立，请检查绑定后再开启自动同步') } catch (e) {} finally { this.saving = false } },
    openPool(row) { this.poolForm = row ? Object.assign(newPool(), row) : newPool(); this.poolVisible = true },
    async submitPool() { this.saving = true; try { await saveStockPool(this.poolForm); this.poolVisible = false; await this.loadData(); this.$message.success('库存池已保存') } catch (e) {} finally { this.saving = false } },
    openBinding(pool, row) { this.bindingForm = Object.assign(newBinding(), row || {}, { poolId: pool.id }); this.bindingVisible = true },
    async submitBinding() { this.saving = true; try { await saveStockBinding(this.bindingForm); this.bindingVisible = false; await this.loadData(); this.$message.success('SKU 绑定已保存') } catch (e) {} finally { this.saving = false } },
    openAdjust(pool) { this.adjustForm = { poolId: pool.id, delta: 0, reason: '' }; this.adjustVisible = true },
    async submitAdjust() { if (!this.adjustForm.delta) return this.$message.warning('请填写增减数量'); this.saving = true; try { await adjustStockPool(this.adjustForm.poolId, this.adjustForm); this.adjustVisible = false; await this.loadData(); this.$message.success('库存已调整') } catch (e) {} finally { this.saving = false } },
    async syncPool(pool) { this.syncingId = pool.id; try { const res = await syncStockPool(pool.id); const data = res.data || {}; if (data.failed) this.$message.warning(`成功 ${data.success || 0}，失败 ${data.failed}`); else this.$message.success(`已同步 ${data.success || 0} 个平台 SKU`); await this.loadData() } catch (e) {} finally { this.syncingId = null } },
    async toggleAuto(pool) { try { await saveStockPool(pool); this.$message.success(pool.autoSync ? '已开启自动同步' : '已关闭自动同步') } catch (e) { pool.autoSync = !pool.autoSync } },
    async removeBinding(binding) { try { await this.$confirm('确定删除该 SKU 绑定？', '提示', { type: 'warning' }); await deleteStockBinding(binding.id); await this.loadData() } catch (e) {} },
    async removePool(pool) { try { await this.$confirm('会同时删除绑定和流水，确定删除？', '危险操作', { type: 'warning' }); await deleteStockPool(pool.id); await this.loadData() } catch (e) {} },
    async showLedger(pool) { const res = await getStockLedger(pool.id); this.ledger = res.data || []; this.ledgerVisible = true },
    handleMore(command, pool) { if (command === 'edit') this.openPool(pool); else if (command === 'ledger') this.showLedger(pool); else if (command === 'delete') this.removePool(pool) },
    statusType(status) { return status === 'SUCCESS' ? 'success' : status === 'PARTIAL' ? 'warning' : 'danger' }
  }
}
</script>

<style scoped>
.stock-page{padding:20px}.stock-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}.stock-heading h2{margin:0 0 5px;color:#24313a}.stock-heading p{margin:0;color:#7b8794;font-size:13px}.stock-alert{margin-bottom:14px}.section-title{display:flex;align-items:center;justify-content:space-between;margin:16px 0 9px;color:#36424c}.pool-title{margin-top:22px}.inline-muted{display:inline;margin-left:10px;font-weight:normal}.candidate-table,.stock-table{background:#fff}.product-cell{display:flex;align-items:center;gap:10px}.product-image{width:42px;height:42px;border-radius:4px;flex:none}.platform-tag{margin-right:5px}.binding-panel{padding:12px 18px}.binding-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}.stock-number{color:#1f5d8f;font-size:20px}.sellable-number{color:#2f855a;font-size:20px}.muted{margin-top:3px;color:#8a96a0;font-size:12px}.sync-error{max-width:280px;margin-top:4px;color:#d14343;font-size:11px;line-height:15px;word-break:break-all}.danger-link{color:#e5484d}@media(max-width:900px){.stock-heading{align-items:flex-start;gap:12px}.form-grid{grid-template-columns:1fr}}
</style>
