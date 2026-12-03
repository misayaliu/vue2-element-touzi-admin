<template>
  <div class="fillcontain">
    <div class="customer-mark-container">
      <!-- 添加客户标记区域 -->
      <el-card class="mark-card">
        <div slot="header">
          <span>客户补发标记管理</span>
        </div>
        <div class="mark-form">
          <el-input
            v-model="customerName"
            placeholder="请输入客户姓名"
            style="width: 300px; margin-right: 10px;"
            clearable
          />
          <el-input
            v-model="customerRemark"
            placeholder="请输入补发原因，例如：雨眉损坏"
            style="width: 420px; margin-right: 10px;"
            maxlength="500"
            clearable
          />
          <el-button type="primary" @click="addCustomerMark" :loading="adding">
            <i class="el-icon-plus"></i> 保存补发标记
          </el-button>
        </div>
        <div class="mark-tips">
          <el-alert
            title="说明：原有订单拦截规则不变；填写的标记备注会随该客户的每张新订单同步到捷达"
            type="info"
            :closable="false"
            show-icon
          />
        </div>
      </el-card>

      <!-- 已标记客户列表 -->
      <el-card class="customer-list-card">
        <div slot="header">
          <span>已做补发标记的客户</span>
          <el-tag type="warning" style="margin-left: 10px;">{{ markedCustomers.length }} 人</el-tag>
        </div>
        <el-table
          :data="markedCustomers"
          style="width: 100%"
          v-loading="loadingCustomers"
          empty-text="暂无标记客户"
        >
          <el-table-column type="index" label="序号" width="80" align="center" />
          <el-table-column prop="customerName" label="客户姓名" align="center">
            <template slot-scope="scope">
              <span>{{ scope.row.displayName || scope.row.customerName }}</span>
              <el-tag v-if="scope.row.platform === 'TIKTOK'" size="mini" type="warning" style="margin-left: 6px;">TikTok</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="remark" label="补发原因" align="center" min-width="220" show-overflow-tooltip>
            <template slot-scope="scope">
              {{ scope.row.remark || '-' }}
            </template>
          </el-table-column>
          <el-table-column prop="markTime" label="标记时间" align="center" width="180">
            <template slot-scope="scope">
              {{ formatDateTime(scope.row.markTime) }}
            </template>
          </el-table-column>
          <el-table-column prop="orderCount" label="拦截订单数" align="center" width="120">
            <template slot-scope="scope">
              <el-tag type="danger" v-if="scope.row.orderCount > 0">{{ scope.row.orderCount }}</el-tag>
              <span v-else>0</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" align="center" width="210">
            <template slot-scope="scope">
              <el-button type="primary" plain size="mini" icon="el-icon-edit" @click="editCustomerMark(scope.row)">修改原因</el-button>
              <el-button
                type="danger"
                size="mini"
                icon="el-icon-delete"
                @click="removeMark(scope.row)"
              >取消标记</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-card>

      <!-- 被标记客户的订单列表 -->
      <el-card class="order-list-card">
        <div slot="header">
          <span>拦截订单列表</span>
          <el-tag type="danger" style="margin-left: 10px;">{{ totalOrders }} 单</el-tag>
        </div>
        
        <!-- 筛选条件 -->
        <div class="filter-bar">
          <el-select
            v-model="filterCustomer"
            placeholder="选择客户"
            clearable
            style="width: 180px; margin-right: 10px;"
            @change="handleFilterChange"
          >
            <el-option
              v-for="item in markedCustomers"
              :key="item.id"
              :label="item.customerName"
              :value="item.customerName"
            />
          </el-select>
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="yyyy-MM-dd"
            style="margin-right: 10px;"
            @change="handleFilterChange"
          />
          <el-button type="primary" @click="refreshOrders" :loading="loadingOrders">
            <i class="el-icon-refresh"></i> 刷新
          </el-button>
        </div>

        <!-- 订单表格 -->
        <el-table
          :data="blockedOrders"
          style="width: 100%"
          v-loading="loadingOrders"
          empty-text="暂无拦截订单"
        >
          <el-table-column type="index" label="序号" width="60" align="center" />
          <el-table-column prop="orderNo" label="订单号" align="center" width="180">
            <template slot-scope="scope">
              <el-tag size="small">{{ scope.row.orderNo }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="customerName" label="客户姓名" align="center" width="120" />
          <el-table-column prop="productName" label="商品名称" align="center" show-overflow-tooltip />
          <el-table-column prop="amount" label="订单金额" align="center" width="120">
            <template slot-scope="scope">
              <span style="color: #f56c6c; font-weight: bold;">{{ scope.row.currency || '' }} {{ scope.row.amount }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="orderTime" label="下单时间" align="center" width="180" />
          <el-table-column prop="status" label="订单状态" align="center" width="120">
            <template slot-scope="scope">
              <el-tag type="warning">{{ scope.row.status || '待处理' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="remark" label="拦截原因" align="center" show-overflow-tooltip>
            <template slot-scope="scope">
              <div @click="editRemark(scope.row)" style="cursor: pointer;">
                <span style="color: #e6a23c;">{{ scope.row.remark || '客户被标记，暂停自动发货' }}</span>
                <i class="el-icon-edit" style="margin-left: 5px; color: #909399;"></i>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" align="center" width="100">
            <template slot-scope="scope">
              <el-button
                type="primary"
                size="mini"
                @click="viewDetail(scope.row)"
              >查看详情</el-button>
            </template>
          </el-table-column>
        </el-table>

        <!-- 分页 -->
        <pagination
          :pageTotal="pageTotal"
          @handleCurrentChange="handleCurrentChange"
          @handleSizeChange="handleSizeChange"
        />
      </el-card>
    </div>

    <!-- 订单详情弹窗 -->
    <el-dialog
      title="订单详情"
      :visible.sync="detailDialogVisible"
      width="600px"
    >
      <el-descriptions :column="2" border v-if="currentOrder">
        <el-descriptions-item label="订单号">{{ currentOrder.orderNo }}</el-descriptions-item>
        <el-descriptions-item label="客户姓名">{{ currentOrder.customerName }}</el-descriptions-item>
        <el-descriptions-item label="商品名称">{{ currentOrder.productName }}</el-descriptions-item>
        <el-descriptions-item label="订单金额">{{ currentOrder.currency || '' }} {{ currentOrder.amount }}</el-descriptions-item>
        <el-descriptions-item label="下单时间">{{ currentOrder.orderTime }}</el-descriptions-item>
        <el-descriptions-item label="订单状态">
          <el-tag type="warning">{{ currentOrder.status || '待处理' }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="收货地址" :span="2">{{ currentOrder.address || '暂无' }}</el-descriptions-item>
        <el-descriptions-item label="拦截原因" :span="2">
          <span style="color: #e6a23c;">{{ currentOrder.remark || '客户被标记，暂停自动发货' }}</span>
        </el-descriptions-item>
      </el-descriptions>
      <div slot="footer">
        <el-button @click="detailDialogVisible = false">关闭</el-button>
      </div>
    </el-dialog>

    <!-- 编辑拦截原因弹窗 -->
    <el-dialog
      title="编辑拦截原因"
      :visible.sync="remarkDialogVisible"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-input
        type="textarea"
        v-model="editingRemark"
        :rows="4"
        placeholder="请输入拦截原因"
      />
      <div slot="footer">
        <el-button @click="remarkDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveRemark" :loading="savingRemark">保存</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import Pagination from "@/components/pagination";
import { 
  addCustomerMark, 
  removeCustomerMark, 
  getMarkedCustomers, 
  getBlockedOrders,
  updateBlockedOrderRemark
} from "@/api/customermark";

export default {
  name: 'CustomerMark',
  components: {
    Pagination
  },
  data() {
    return {
      // 添加标记
      customerName: '',
      customerRemark: '',
      adding: false,
      
      // 已标记客户列表
      loadingCustomers: false,
      markedCustomers: [],
      
      // 订单列表
      loadingOrders: false,
      blockedOrders: [],
      totalOrders: 0,
      pageTotal: 0,
      
      // 筛选条件
      filterCustomer: '',
      dateRange: [],
      
      // 分页参数
      page: 1,
      limit: 20,
      
      // 详情弹窗
      detailDialogVisible: false,
      currentOrder: null,

      // 编辑拦截原因弹窗
      remarkDialogVisible: false,
      editingRemark: '',
      editingOrderNo: '',
      savingRemark: false
    }
  },
  mounted() {
    this.initData();
  },
  methods: {
    // 初始化数据 - 先获取标记客户列表，再获取订单列表
    async initData() {
      await this.getMarkedCustomers();
      await this.getBlockedOrders();
    },

    // 添加客户标记
    async addCustomerMark() {
      if (!this.customerName.trim()) {
        this.$message.warning('请输入客户姓名');
        return;
      }
      if (!this.customerRemark.trim()) {
        this.$message.warning('请输入补发标记原因');
        return;
      }
      
      // 检查是否已在当前列表中（避免重复添加）
      this.adding = true;
      try {
        const res = await addCustomerMark({ 
          customerName: this.customerName.trim(),
          remark: this.customerRemark.trim()
        });
        
        if (res.code === 200 || res.success) {
          this.$message.success('客户补发标记已保存');
          this.customerName = '';
          this.customerRemark = '';
          this.getMarkedCustomers();
          this.getBlockedOrders(); // 刷新订单列表
        } else {
          this.$message.error(res.message || '标记失败');
        }
      } catch (error) {
        this.$message.error('标记失败：' + (error.message || '未知错误'));
      } finally {
        this.adding = false;
      }
    },
    editCustomerMark(row) {
      this.customerName = row.customerName || '';
      this.customerRemark = row.remark || '';
      this.$nextTick(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    },
    
    // 获取已标记客户列表
    async getMarkedCustomers() {
      this.loadingCustomers = true;
      try {
        const res = await getMarkedCustomers();
        if (res.code === 200 || res.success) {
          this.markedCustomers = res.data || [];
        } else {
          this.$message.error(res.message || '获取客户列表失败');
        }
      } catch (error) {
        this.$message.error('获取客户列表失败：' + (error.message || '未知错误'));
      } finally {
        this.loadingCustomers = false;
      }
    },
    
    // 取消标记
    async removeMark(row) {
      this.$confirm(`确定取消对 "${row.customerName}" 的标记吗？`, '提示', {
        type: 'warning'
      }).then(async () => {
        try {
          const res = await removeCustomerMark(row.id);
          if (res.code === 200 || res.success) {
            this.$message.success('已取消标记');
            this.getMarkedCustomers();
            this.getBlockedOrders();
          } else {
            this.$message.error(res.message || '操作失败');
          }
        } catch (error) {
          this.$message.error('操作失败：' + (error.message || '未知错误'));
        }
      }).catch(() => {});
    },
    
    // 获取拦截订单列表
    async getBlockedOrders() {
      this.loadingOrders = true;
      try {
        const params = {
          page: this.page,
          limit: this.limit,
          customerName: this.filterCustomer || undefined,
          startDate: this.dateRange && this.dateRange[0] ? this.dateRange[0] : undefined,
          endDate: this.dateRange && this.dateRange[1] ? this.dateRange[1] : undefined
        };
        
        const res = await getBlockedOrders(params);
        if (res.code === 200 || res.success) {
          const data = res.data || {};
          // 过滤掉已取消标记客户的订单
          const allOrders = data.data || [];
          const markedCustomerNames = this.markedCustomers.map(c => c.customerName);
          this.blockedOrders = allOrders.filter(order => markedCustomerNames.includes(order.customerName));
          this.totalOrders = this.blockedOrders.length;
          this.pageTotal = this.blockedOrders.length;
        } else {
          this.$message.error(res.message || '获取订单列表失败');
        }
      } catch (error) {
        this.$message.error('获取订单列表失败：' + (error.message || '未知错误'));
      } finally {
        this.loadingOrders = false;
      }
    },
    
    // 筛选条件变化
    handleFilterChange() {
      this.page = 1;
      this.getBlockedOrders();
    },
    
    // 刷新订单
    refreshOrders() {
      this.getBlockedOrders();
    },

    // 查看详情
    viewDetail(row) {
      this.currentOrder = { ...row };
      this.detailDialogVisible = true;
    },

    // 编辑拦截原因
    editRemark(row) {
      this.editingOrderNo = row.orderNo;
      this.editingRemark = row.remark || '';
      this.remarkDialogVisible = true;
    },

    // 保存拦截原因
    async saveRemark() {
      this.savingRemark = true;
      try {
        const res = await updateBlockedOrderRemark(this.editingOrderNo, this.editingRemark);
        if (res.code === 200 || res.success) {
          // 更新前端显示
          const order = this.blockedOrders.find(o => o.orderNo === this.editingOrderNo);
          if (order) {
            order.remark = this.editingRemark;
          }
          this.$message.success('拦截原因已更新');
          this.remarkDialogVisible = false;
        } else {
          this.$message.error(res.message || '更新失败');
        }
      } catch (error) {
        this.$message.error('更新失败：' + (error.message || '未知错误'));
      } finally {
        this.savingRemark = false;
      }
    },

    // 分页
    handleCurrentChange(val) {
      this.page = val;
      this.getBlockedOrders();
    },

    handleSizeChange(val) {
      this.limit = val;
      this.page = 1;
      this.getBlockedOrders();
    },

    // 格式化日期时间
    formatDateTime(dateStr) {
      if (!dateStr) return '';
      const date = new Date(dateStr);
      return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }
  }
}
</script>

<style lang="less" scoped>
.customer-mark-container {
  padding: 20px;
  
  .mark-card {
    margin-bottom: 20px;
    
    .mark-form {
      display: flex;
      align-items: center;
      margin-bottom: 15px;
    }
    
    .mark-tips {
      margin-top: 10px;
    }
  }
  
  .customer-list-card {
    margin-bottom: 20px;
  }
  
  .order-list-card {
    .filter-bar {
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
  }
  
  /deep/ .el-card__header {
    font-weight: bold;
    font-size: 16px;
  }
}
</style>
