<template>
  <div class="todo-page">
    <div class="page-heading">
      <div>
        <h2>待办事项</h2>
        <span class="heading-count">{{ headingCountText }}</span>
      </div>
      <div class="heading-actions">
        <el-button
          v-if="canUseStockMapping"
          icon="el-icon-connection"
          :loading="syncingMappings"
          @click="syncStockMappings"
        >同步库存映射</el-button>
        <el-button
          icon="el-icon-refresh"
          :loading="syncingRefunds"
          @click="syncRefunds"
        >同步Shopee退款</el-button>
        <el-button type="primary" icon="el-icon-plus" @click="openCreateDialog">新建待办</el-button>
      </div>
    </div>

    <div class="summary-strip">
      <div v-for="item in summaryItems" :key="item.key" class="summary-item">
        <span class="summary-label">{{ item.label }}</span>
        <strong :class="['summary-value', item.className]">{{ item.value }}</strong>
      </div>
    </div>

    <div class="filter-bar">
      <el-input
        v-model.trim="filters.keyword"
        class="keyword-input"
        clearable
        prefix-icon="el-icon-search"
        placeholder="搜索标题或描述"
        @clear="handleFilterChange"
        @keyup.enter.native="handleFilterChange"
      />
      <el-radio-group v-model="filters.status" size="small" @change="handleFilterChange">
        <el-radio-button label="">全部</el-radio-button>
        <el-radio-button label="unfinished">未完成</el-radio-button>
        <el-radio-button label="0">待处理</el-radio-button>
        <el-radio-button label="1">进行中</el-radio-button>
        <el-radio-button label="2">已完成</el-radio-button>
      </el-radio-group>
      <el-select
        v-model="filters.priority"
        class="compact-select"
        size="small"
        placeholder="优先级"
        @change="handleFilterChange"
      >
        <el-option label="全部优先级" value="" />
        <el-option label="高优先级" value="2" />
        <el-option label="普通" value="1" />
        <el-option label="低优先级" value="0" />
      </el-select>
      <el-select
        v-model="filters.dueFilter"
        class="compact-select"
        size="small"
        @change="handleFilterChange"
      >
        <el-option label="全部时间" value="all" />
        <el-option label="今天截止" value="today" />
        <el-option label="已经逾期" value="overdue" />
        <el-option label="无截止时间" value="noDueDate" />
      </el-select>
      <el-select
        v-model="filters.sourceType"
        class="compact-select"
        size="small"
        @change="handleFilterChange"
      >
        <el-option label="全部来源" value="" />
        <el-option label="手工待办" value="manual" />
        <el-option label="虾皮推送" value="shopee_refund" />
        <el-option v-if="canUseStockMapping" label="库存映射" value="stock_mapping" />
      </el-select>
      <el-select
        v-model="filters.dealUserId"
        class="assignee-filter"
        size="small"
        filterable
        @change="handleFilterChange"
      >
        <el-option label="全部负责人" value="" />
        <el-option label="未指定" :value="0" />
        <el-option
          v-for="staff in staffList"
          :key="staff.id"
          :label="staff.name || staff.code"
          :value="staff.id"
        />
      </el-select>
      <el-tooltip content="刷新" placement="top">
        <el-button class="refresh-button" icon="el-icon-refresh" circle @click="loadData" />
      </el-tooltip>
    </div>

    <div class="todo-list" v-loading="loading">
      <div class="list-header">
        <span></span>
        <span>待办内容</span>
        <span>负责人</span>
        <span>优先级</span>
        <span>状态</span>
        <span>截止时间</span>
        <span>操作</span>
      </div>

      <template v-if="todos.length">
        <div
          v-for="todo in todos"
          :key="todo.id"
          :class="['todo-row', {
            completed: todo.status === 2,
            overdue: isOverdue(todo),
            'mapping-conflict': todo.stockMappingProposal && todo.stockMappingProposal.conflictFlag
          }]"
        >
          <el-tooltip :content="todo.sourceType === 'stock_mapping' ? '库存映射需使用审核按钮' : (todo.status === 2 ? '恢复为待处理' : '标记为完成')" placement="top">
            <el-button
              :class="['complete-button', { checked: todo.status === 2 }]"
              :icon="todo.status === 2 ? 'el-icon-check' : ''"
              :disabled="todo.sourceType === 'stock_mapping'"
              circle
              @click="toggleComplete(todo)"
            />
          </el-tooltip>

          <div class="todo-content">
            <div class="title-line">
              <el-tag v-if="todo.sourceType === 'shopee_refund'" type="warning" size="mini">
                虾皮推送
              </el-tag>
              <el-tag v-if="todo.sourceType === 'stock_mapping'" type="success" size="mini">
                库存映射
              </el-tag>
              <el-tag
                v-if="todo.stockMappingProposal && todo.stockMappingProposal.conflictFlag"
                type="danger"
                size="mini"
              >疑似冲突</el-tag>
              <div class="todo-title">{{ todo.content }}</div>
            </div>
            <template v-if="todo.sourceType === 'stock_mapping' && todo.stockMappingProposal">
              <div
                v-if="todo.stockMappingProposal.conflictFlag"
                class="mapping-conflict-alert"
              >
                <i class="el-icon-warning-outline" />
                <span>{{ todo.stockMappingProposal.conflictDetail || '同国家同 Variation 的库存组合发生变化，请重点核对' }}</span>
              </div>
              <div class="mapping-compare">
                <div class="mapping-side platform-side">
                  <el-image
                    class="mapping-image"
                    :src="todo.stockMappingProposal.platformImage"
                    fit="cover"
                  >
                    <div slot="error" class="mapping-image-empty"><i class="el-icon-picture-outline" /></div>
                  </el-image>
                  <div class="mapping-side-info">
                    <strong>平台 SKU</strong>
                    <span class="mapping-sku">{{ todo.stockMappingProposal.shopeeSku || '-' }}</span>
                    <small>国家：{{ todo.stockMappingProposal.country || '-' }}</small>
                    <small>Variation ID：{{ todo.stockMappingProposal.modelId || '-' }}</small>
                  </div>
                </div>
                <div class="mapping-arrow">
                  <i class="el-icon-right" />
                </div>
                <div class="mapping-side stock-side">
                  <el-image
                    class="mapping-image"
                    :src="todo.stockMappingProposal.stockImage"
                    fit="cover"
                  >
                    <div slot="error" class="mapping-image-empty"><i class="el-icon-picture-outline" /></div>
                  </el-image>
                  <div class="mapping-side-info">
                    <strong>捷达库存 SKU</strong>
                    <span class="mapping-sku">{{ todo.stockMappingProposal.stockSku || '-' }}</span>
                    <small>库存编码：{{ todo.stockMappingProposal.sysCode || '-' }}</small>
                    <small>每件扣减：{{ todo.stockMappingProposal.num || 1 }}</small>
                  </div>
                </div>
              </div>
            </template>
            <div
              v-if="todo.dealContent && !(todo.sourceType === 'stock_mapping' && todo.stockMappingProposal)"
              :class="['todo-description', {
                'mapping-description': todo.sourceType === 'stock_mapping',
                'jd-packing-description': todo.sourceType === 'jd_packing_deadline'
              }]"
            >{{ todo.dealContent }}</div>
            <div
              v-if="todo.sourceType === 'shopee_refund' && refundCustomerMessage(todo)"
              class="refund-customer-message"
            >
              <strong>客户说明</strong>
              <span>{{ refundCustomerMessage(todo) }}</span>
            </div>
            <div v-if="todo.sourceType === 'shopee_refund' && todo.attachments && todo.attachments.length" class="refund-evidence-label">客户凭证 · {{ todo.attachments.filter(isImageAttachment).length }} 张图片</div>
            <div v-if="todo.attachments && todo.attachments.length" class="todo-inline-attachments">
              <template v-for="file in todo.attachments">
                <el-image
                  v-if="isImageAttachment(file)"
                  :key="`image-${file.id}`"
                  class="todo-inline-image"
                  :src="attachmentPreviewUrl(todo, file)"
                  :preview-src-list="todoImagePreviews(todo)"
                  fit="cover"
                  :title="file.originalName"
                >
                  <button slot="error" type="button" class="todo-inline-file image-placeholder" @click.stop="downloadListAttachment(todo, file)"><i class="el-icon-picture-outline" /> 下载图片</button>
                </el-image>
                <button
                  v-else
                  :key="`file-${file.id}`"
                  type="button"
                  class="todo-inline-file"
                  :title="file.originalName"
                  @click.stop="downloadListAttachment(todo, file)"
                ><i class="el-icon-paperclip" /> {{ file.originalName }}</button>
              </template>
            </div>
            <div v-if="todo.sourceType === 'shopee_refund'" class="source-reference">
              <span>退款单 {{ todo.sourceId }}</span>
              <span v-if="todo.sourceStatus">{{ sourceStatusLabel(todo.sourceStatus) }}</span>
            </div>
            <div v-if="todo.sourceType === 'stock_mapping'" class="source-reference mapping-reference">
              <span>来源订单 {{ todo.sourceOrderSn || '-' }}</span>
              <span>{{ sourceStatusLabel(todo.sourceStatus) }}</span>
            </div>
            <div class="mobile-meta">
              <span v-if="todo.sourceType === 'shopee_refund'">虾皮推送</span>
              <span v-if="todo.sourceType === 'stock_mapping'">库存映射</span>
              <span>负责人：{{ todo.dealUserName || '未指定' }}</span>
              <span>{{ priorityLabel(todo.priority) }}</span>
              <span>{{ statusLabel(todo.status) }}</span>
              <span v-if="todo.dueTime">{{ formatDate(todo.dueTime) }}</span>
            </div>
          </div>

          <div class="assignee-cell desktop-cell">
            <span v-if="todo.dealUserName" class="assignee-avatar">
              <img v-if="todo.dealUserAvatar" :src="todo.dealUserAvatar" :alt="todo.dealUserName">
              <template v-else>{{ todo.dealUserName.slice(0, 1) }}</template>
            </span>
            <span :class="{ muted: !todo.dealUserName }">{{ todo.dealUserName || '未指定' }}</span>
          </div>

          <div class="priority-cell desktop-cell">
            <el-tag :type="priorityType(todo.priority)" size="small">
              {{ priorityLabel(todo.priority) }}
            </el-tag>
          </div>

          <div class="status-cell desktop-cell">
            <el-tag
              v-if="todo.sourceType === 'stock_mapping'"
              :type="mappingReviewType(todo.sourceStatus)"
              size="small"
            >{{ sourceStatusLabel(todo.sourceStatus) }}</el-tag>
            <el-select
              v-else
              :value="todo.status"
              size="mini"
              class="status-select"
              @change="changeStatus(todo, $event)"
            >
              <el-option label="待处理" :value="0" />
              <el-option label="进行中" :value="1" />
              <el-option label="已完成" :value="2" />
            </el-select>
          </div>

          <div class="due-cell desktop-cell">
            <template v-if="todo.dueTime">
              <i class="el-icon-time" />
              <span>{{ formatDate(todo.dueTime) }}</span>
              <em v-if="isOverdue(todo)">已逾期</em>
            </template>
            <span v-else class="muted">未设置</span>
          </div>

          <div class="action-cell">
            <el-tooltip content="协作详情" placement="top">
              <el-button type="primary" icon="el-icon-chat-dot-round" circle plain @click="openCollaboration(todo)" />
            </el-tooltip>
            <template v-if="canUseStockMapping && todo.sourceType === 'stock_mapping' && todo.sourceStatus === 'PENDING_REVIEW'">
              <el-tooltip content="审核通过并写入正式映射" placement="top">
                <el-button
                  type="success"
                  icon="el-icon-check"
                  circle
                  :loading="reviewingTaskId === todo.id"
                  @click="reviewMapping(todo, true)"
                />
              </el-tooltip>
              <el-tooltip content="驳回，不写入映射" placement="top">
                <el-button
                  type="danger"
                  icon="el-icon-close"
                  circle
                  plain
                  :disabled="reviewingTaskId === todo.id"
                  @click="reviewMapping(todo, false)"
                />
              </el-tooltip>
            </template>
            <span v-else-if="todo.sourceType === 'stock_mapping'" class="reviewed-label">
              {{ sourceStatusLabel(todo.sourceStatus) }}
            </span>
            <template v-else>
              <el-tooltip content="编辑" placement="top">
                <el-button icon="el-icon-edit" circle @click="openEditDialog(todo)" />
              </el-tooltip>
              <el-tooltip content="删除" placement="top">
                <el-button type="danger" icon="el-icon-delete" circle plain @click="confirmDelete(todo)" />
              </el-tooltip>
            </template>
          </div>
        </div>
      </template>
      <div v-else class="empty-state">
        <i class="el-icon-document" />
        <span>暂无待办事项</span>
      </div>
    </div>

    <div v-if="total > 0" class="pagination-bar">
      <el-pagination
        :current-page="pagination.currentPage"
        :page-size="pagination.pageSize"
        :page-sizes="[10, 20, 50]"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="handleSizeChange"
        @current-change="handleCurrentChange"
      />
    </div>

    <el-dialog
      :title="form.id ? '编辑待办' : '新建待办'"
      :visible.sync="dialogVisible"
      custom-class="todo-dialog"
      width="620px"
      :close-on-click-modal="false"
      @closed="resetForm"
    >
      <el-form ref="todoForm" :model="form" :rules="rules" label-position="top" @paste.native="handleTodoPaste">
        <el-form-item label="标题" prop="content">
          <el-input
            v-model.trim="form.content"
            maxlength="200"
            show-word-limit
            placeholder="请输入待办标题"
          />
        </el-form-item>
        <el-form-item label="描述" prop="dealContent">
          <el-input
            v-model="form.dealContent"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="补充相关信息"
          />
        </el-form-item>
        <div class="form-grid">
          <el-form-item label="优先级" prop="priority">
            <el-select v-model="form.priority">
              <el-option label="低" :value="0" />
              <el-option label="普通" :value="1" />
              <el-option label="高" :value="2" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态" prop="status">
            <el-select v-model="form.status">
              <el-option label="待处理" :value="0" />
              <el-option label="进行中" :value="1" />
              <el-option label="已完成" :value="2" />
            </el-select>
          </el-form-item>
        </div>
        <el-form-item label="负责人" prop="dealUserId">
          <el-select v-model="form.dealUserId" filterable clearable placeholder="请选择负责员工">
            <el-option
              v-for="staff in staffList"
              :key="staff.id"
              :label="staff.name || staff.code"
              :value="staff.id"
            >
              <span>{{ staff.name || staff.code }}</span>
              <span v-if="staff.name && staff.code" class="staff-code">{{ staff.code }}</span>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="截止时间" prop="dueTime">
          <el-date-picker
            v-model="form.dueTime"
            type="datetime"
            value-format="yyyy-MM-dd HH:mm:ss"
            format="yyyy-MM-dd HH:mm"
            placeholder="选择截止时间"
            :default-time="'18:00:00'"
          />
        </el-form-item>
        <el-form-item :label="form.id ? '新增图片或附件' : '图片或附件'" class="todo-attachment-form-item">
          <el-upload
            ref="pendingAttachmentUpload"
            class="todo-attachment-drop"
            action=""
            drag
            multiple
            :auto-upload="false"
            :show-file-list="false"
            :on-change="handlePendingAttachmentChange"
          >
            <i class="el-icon-upload" />
            <div class="el-upload__text">拖入文件，或<em>点击选择</em></div>
            <div slot="tip" class="attachment-paste-tip">
              <i class="el-icon-picture-outline" /> 截图后在此弹窗按 Ctrl+V，可直接粘贴图片
            </div>
          </el-upload>
          <div v-if="pendingAttachments.length" class="pending-attachment-list">
            <div v-for="attachment in pendingAttachments" :key="attachment.uid" class="pending-attachment-item">
              <el-image
                v-if="attachment.previewUrl"
                :src="attachment.previewUrl"
                :preview-src-list="[attachment.previewUrl]"
                fit="cover"
              />
              <span v-else class="pending-file-icon"><i class="el-icon-document" /></span>
              <div class="pending-file-info">
                <strong :title="attachment.name">{{ attachment.name }}</strong>
                <span>{{ formatFileSize(attachment.size) }}</span>
              </div>
              <el-button
                type="text"
                icon="el-icon-close"
                aria-label="移除附件"
                @click="removePendingAttachment(attachment.uid)"
              />
            </div>
          </div>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveTodo">保存</el-button>
      </div>
    </el-dialog>

    <el-dialog
      title="待办协作"
      :visible.sync="collaborationVisible"
      custom-class="collaboration-dialog"
      width="820px"
      :close-on-click-modal="false"
    >
      <div v-loading="collaborationLoading" class="collaboration-body">
        <template v-if="activeTodo">
          <div class="collaboration-heading">
            <div>
              <strong>{{ activeTodo.content }}</strong>
              <div class="collaboration-meta">
                负责人：{{ activeTodo.dealUserName || '未指定' }} · {{ statusLabel(activeTodo.status) }}
              </div>
            </div>
            <el-button
              :type="collaboration.followed ? 'warning' : 'primary'"
              :icon="collaboration.followed ? 'el-icon-star-on' : 'el-icon-star-off'"
              size="small"
              :loading="following"
              @click="toggleFollow"
            >{{ collaboration.followed ? '取消关注' : '关注' }}</el-button>
          </div>
          <div class="followers-line">
            <span class="section-label">关注人</span>
            <template v-if="collaboration.followers.length">
              <el-tag
                v-for="person in collaboration.followers"
                :key="person.staffId"
                size="mini"
                type="info"
              >
                <img v-if="person.staffAvatar" class="inline-person-avatar" :src="person.staffAvatar" :alt="person.staffName">
                {{ person.staffName }}
              </el-tag>
            </template>
            <span v-else class="muted">暂无关注人</span>
          </div>

          <el-tabs v-model="collaborationTab">
            <el-tab-pane :label="`评论 ${collaboration.comments.length}`" name="comments">
              <div class="comment-compose">
                <el-input
                  v-model="commentText"
                  type="textarea"
                  :rows="3"
                  maxlength="2000"
                  show-word-limit
                  placeholder="补充处理信息或 @ 同事需要关注的事项"
                />
                <el-button type="primary" :loading="commenting" @click="submitComment">发表评论</el-button>
              </div>
              <div v-if="collaboration.comments.length" class="comment-list">
                <div v-for="comment in collaboration.comments" :key="comment.id" class="comment-item">
                  <span class="comment-avatar">
                    <img v-if="comment.createUserAvatar" :src="comment.createUserAvatar" :alt="comment.createUserName">
                    <template v-else>{{ (comment.createUserName || '?').slice(0, 1) }}</template>
                  </span>
                  <div>
                    <div class="comment-author">
                      <strong>{{ comment.createUserName }}</strong>
                      <span>{{ formatDate(comment.createdTime) }}</span>
                    </div>
                    <div class="comment-content">{{ comment.content }}</div>
                  </div>
                </div>
              </div>
              <div v-else class="collaboration-empty">暂无评论</div>
            </el-tab-pane>

            <el-tab-pane :label="`附件 ${collaboration.attachments.length}`" name="attachments">
              <div class="attachment-toolbar">
                <el-upload
                  action=""
                  :show-file-list="false"
                  :http-request="uploadAttachment"
                  :before-upload="beforeAttachmentUpload"
                >
                  <el-button type="primary" size="small" icon="el-icon-upload2" :loading="uploadingAttachment">
                    上传附件
                  </el-button>
                </el-upload>
                <span>单个文件最大 20MB</span>
              </div>
              <div v-if="collaboration.attachments.length" class="attachment-list">
                <div v-for="file in collaboration.attachments" :key="file.id" class="attachment-item">
                  <i class="el-icon-document" />
                  <div class="attachment-info">
                    <strong>{{ file.originalName }}</strong>
                    <span>{{ formatFileSize(file.fileSize) }} · {{ file.createUserName }} · {{ formatDate(file.createdTime) }}</span>
                  </div>
                  <el-button type="text" @click="downloadAttachment(file)">下载</el-button>
                  <el-button type="text" class="attachment-delete" @click="removeAttachment(file)">删除</el-button>
                </div>
              </div>
              <div v-else class="collaboration-empty">暂无附件</div>
            </el-tab-pane>

            <el-tab-pane :label="`处理日志 ${collaboration.logs.length}`" name="logs">
              <div v-if="collaboration.logs.length" class="log-list">
                <div v-for="entry in collaboration.logs" :key="entry.id" class="log-item">
                  <img v-if="entry.operatorAvatar" class="log-avatar" :src="entry.operatorAvatar" :alt="entry.operatorName">
                  <span v-else class="log-dot" />
                  <div>
                    <div><strong>{{ entry.operatorName }}</strong> {{ entry.detail }}</div>
                    <span>{{ formatDate(entry.createdTime) }}</span>
                  </div>
                </div>
              </div>
              <div v-else class="collaboration-empty">暂无处理日志</div>
            </el-tab-pane>
          </el-tabs>
        </template>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import dayjs from 'dayjs'
import {
  addTodoComment,
  createTodo,
  deleteTodoAttachment,
  deleteTodo,
  downloadTodoAttachment,
  getTodoCollaboration,
  getTodoList,
  getTodoStaffOptions,
  getTodoStats,
  reviewStockMappingTodo,
  syncShopeeRefundTodos,
  syncStockMappingTodos,
  toggleTodoFollow,
  updateTodo,
  updateTodoStatus,
  uploadTodoAttachment
} from '@/api/todo'
import { getToken } from '@/utils/auth'
import { appUrl } from '@/utils/env'

const emptyForm = () => ({
  id: null,
  content: '',
  dealContent: '',
  priority: 1,
  status: 0,
  dealUserId: null,
  dueTime: null
})

export default {
  name: 'TodoList',
  data() {
    return {
      loading: false,
      saving: false,
      syncingRefunds: false,
      syncingMappings: false,
      reviewingTaskId: null,
      dialogVisible: false,
      collaborationVisible: false,
      collaborationLoading: false,
      following: false,
      commenting: false,
      uploadingAttachment: false,
      pendingAttachments: [],
      collaborationTab: 'comments',
      activeTodo: null,
      commentText: '',
      collaboration: {
        followed: false,
        followers: [],
        comments: [],
        attachments: [],
        logs: []
      },
      todos: [],
      staffList: [],
      total: 0,
      stats: {
        total: 0,
        pending: 0,
        inProgress: 0,
        completed: 0,
        overdue: 0
      },
      filters: {
        keyword: '',
        status: '',
        priority: '',
        dueFilter: 'all',
        sourceType: '',
        dealUserId: ''
      },
      pagination: {
        currentPage: 1,
        pageSize: 20
      },
      form: emptyForm(),
      rules: {
        content: [
          { required: true, message: '请输入待办标题', trigger: 'blur' },
          { max: 200, message: '标题不能超过200个字符', trigger: 'blur' }
        ],
        dealContent: [
          { max: 2000, message: '描述不能超过2000个字符', trigger: 'blur' }
        ],
        dealUserId: [
          { required: true, message: '请选择负责人', trigger: 'change' }
        ]
      }
    }
  },
  computed: {
    canUseStockMapping() { return this.$store.getters.hasFeature('CROSS_STOCK') },
    headingCountText() {
      return this.isMyPendingView
        ? `${this.total} 项我的未完成待办`
        : `${this.stats.pending + this.stats.inProgress} 项待处理`
    },
    isMyPendingView() {
      return this.$route.query.mine === '1' && this.filters.status === 'unfinished'
    },
    summaryItems() {
      return [
        { key: 'total', label: '全部', value: this.stats.total, className: '' },
        { key: 'pending', label: '待处理', value: this.stats.pending, className: 'pending' },
        { key: 'inProgress', label: '进行中', value: this.stats.inProgress, className: 'progress' },
        { key: 'completed', label: '已完成', value: this.stats.completed, className: 'done' },
        { key: 'overdue', label: '已逾期', value: this.stats.overdue, className: 'late' }
      ]
    }
  },
  created() {
    this.initialize()
    this.$root.$on('todo-show-my-pending', this.showMyPending)
  },
  beforeDestroy() {
    this.$root.$off('todo-show-my-pending', this.showMyPending)
  },
  watch: {
    '$route.query': {
      deep: true,
      handler() {
        this.applyRouteFilters()
        this.pagination.currentPage = 1
        this.loadData()
      }
    }
  },
  methods: {
    async openCollaboration(todo) {
      this.activeTodo = todo
      this.collaborationVisible = true
      this.collaborationTab = 'comments'
      this.commentText = ''
      await this.loadCollaboration()
    },
    async loadCollaboration() {
      if (!this.activeTodo) return
      this.collaborationLoading = true
      try {
        const res = await getTodoCollaboration(this.activeTodo.id)
        this.collaboration = Object.assign({
          followed: false,
          followers: [],
          comments: [],
          attachments: [],
          logs: []
        }, res.data || {})
      } catch (error) {
        this.$message.error('协作详情加载失败')
      } finally {
        this.collaborationLoading = false
      }
    },
    async toggleFollow() {
      if (!this.activeTodo) return
      this.following = true
      try {
        const res = await toggleTodoFollow(this.activeTodo.id, getToken('Name'))
        this.$message.success(res.data ? '已关注该待办' : '已取消关注')
        await this.loadCollaboration()
      } catch (error) {
        this.$message.error((error && error.message) || '关注状态更新失败')
      } finally {
        this.following = false
      }
    },
    async submitComment() {
      const content = this.commentText.trim()
      if (!content) {
        this.$message.warning('请输入评论内容')
        return
      }
      this.commenting = true
      try {
        await addTodoComment(this.activeTodo.id, content)
        this.commentText = ''
        await this.loadCollaboration()
      } catch (error) {
        this.$message.error('评论发表失败')
      } finally {
        this.commenting = false
      }
    },
    beforeAttachmentUpload(file) {
      if (file.size > 20 * 1024 * 1024) {
        this.$message.error('附件不能超过20MB')
        return false
      }
      return true
    },
    async uploadAttachment(options) {
      this.uploadingAttachment = true
      try {
        await uploadTodoAttachment(this.activeTodo.id, options.file)
        this.$message.success('附件上传成功')
        if (options.onSuccess) options.onSuccess()
        await this.loadCollaboration()
        await this.loadData()
      } catch (error) {
        if (options.onError) options.onError(error)
        this.$message.error('附件上传失败')
      } finally {
        this.uploadingAttachment = false
      }
    },
    async downloadAttachment(file) {
      return this.downloadListAttachment(this.activeTodo, file)
    },
    async downloadListAttachment(todo, file) {
      if (!todo) return
      try {
        const response = await downloadTodoAttachment(todo.id, file.id)
        const blob = await this.attachmentBlob(response)
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = file.originalName || 'attachment'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
      } catch (error) {
        this.$message.error((error && error.message) || '附件下载失败')
      }
    },
    async attachmentBlob(response) {
      const data = response && Object.prototype.hasOwnProperty.call(response, 'data') ? response.data : response
      const blob = data instanceof Blob ? data : new Blob([data])
      if (String(blob.type || '').toLowerCase().includes('application/json')) {
        let message = '附件下载失败'
        try {
          const payload = JSON.parse(await blob.text())
          message = payload.msg || payload.message || message
        } catch (ignored) {}
        throw new Error(message)
      }
      return blob
    },
    isImageAttachment(file) {
      if (!file) return false
      if (/^image\//i.test(file.contentType || '')) return true
      return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.originalName || '')
    },
    refundCustomerMessage(todo) {
      const line = String((todo && todo.dealContent) || '').split(/\r?\n/)
        .find(item => /^\s*客户说明[:：]/.test(item))
      return line ? line.replace(/^\s*客户说明[:：]\s*/, '').trim() : ''
    },
    todoImagePreviews(todo) {
      return (todo.attachments || []).filter(this.isImageAttachment)
        .map(file => this.attachmentPreviewUrl(todo, file))
    },
    attachmentPreviewUrl(todo, file) {
      const base = String(appUrl || '').replace(/\/$/, '')
      return `${base}/api/todos/${todo.id}/attachments/${file.id}?inline=true`
    },
    removeAttachment(file) {
      this.$confirm(`确定删除附件“${file.originalName}”吗？`, '删除附件', {
        type: 'warning'
      }).then(async () => {
        try {
          await deleteTodoAttachment(this.activeTodo.id, file.id)
          this.$message.success('附件已删除')
          await this.loadCollaboration()
          await this.loadData()
        } catch (error) {
          this.$message.error('附件删除失败')
        }
      }).catch(() => {})
    },
    formatFileSize(value) {
      const size = Number(value || 0)
      if (size < 1024) return `${size} B`
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
      return `${(size / 1024 / 1024).toFixed(1)} MB`
    },
    async initialize() {
      await Promise.all([this.loadStaff(), this.loadStats()])
      this.applyRouteFilters()
      await this.loadData()
    },
    applyRouteFilters() {
      if (this.$route.query.status === 'unfinished') {
        this.filters.status = 'unfinished'
      }
      if (this.$route.query.mine === '1') {
        const loginCode = getToken('Name')
        const currentStaff = this.staffList.find(staff =>
          staff.code === loginCode || staff.name === loginCode
        )
        if (currentStaff) {
          this.filters.dealUserId = currentStaff.id
        }
      }
    },
    showMyPending() {
      this.applyRouteFilters()
      this.pagination.currentPage = 1
      this.loadData()
    },
    async loadStaff() {
      try {
        const res = await getTodoStaffOptions()
        this.staffList = (res.data || []).filter(staff => !staff.deletedAt)
      } catch (error) {
        this.$message.error('员工列表加载失败')
      }
    },
    async loadStats() {
      try {
        const res = await getTodoStats()
        this.stats = Object.assign({}, this.stats, res.data || {})
      } catch (error) {
        this.$message.error('待办统计加载失败')
      }
    },
    async loadData(refreshStats = false) {
      this.loading = true
      try {
        const [listRes, statsRes] = await Promise.all([
          getTodoList({
            keyword: this.filters.keyword || undefined,
            status: this.filters.status === '' || this.filters.status === 'unfinished'
              ? undefined : Number(this.filters.status),
            unfinishedOnly: this.filters.status === 'unfinished' ? true : undefined,
            priority: this.filters.priority === '' ? undefined : Number(this.filters.priority),
            dueFilter: this.filters.dueFilter,
            sourceType: this.filters.sourceType || undefined,
            dealUserId: this.filters.dealUserId === '' ? undefined : Number(this.filters.dealUserId),
            currentPage: this.pagination.currentPage,
            pageSize: this.pagination.pageSize
          }),
          refreshStats ? getTodoStats() : Promise.resolve(null)
        ])
        const page = listRes.data || {}
        this.todos = page.records || []
        this.total = Number(page.total || 0)
        if (statsRes) this.stats = Object.assign({}, this.stats, statsRes.data || {})
      } catch (error) {
        this.$message.error('待办事项加载失败')
      } finally {
        this.loading = false
      }
    },
    handleFilterChange() {
      this.pagination.currentPage = 1
      this.loadData()
    },
    handleSizeChange(size) {
      this.pagination.pageSize = size
      this.pagination.currentPage = 1
      this.loadData()
    },
    handleCurrentChange(page) {
      this.pagination.currentPage = page
      this.loadData()
    },
    openCreateDialog() {
      this.form = emptyForm()
      this.clearPendingAttachments()
      this.dialogVisible = true
    },
    openEditDialog(todo) {
      this.form = {
        id: todo.id,
        content: todo.content || '',
        dealContent: todo.dealContent || '',
        priority: todo.priority == null ? 1 : todo.priority,
        status: todo.status == null ? 0 : todo.status,
        dealUserId: todo.dealUserId || null,
        dueTime: todo.dueTime || null
      }
      this.clearPendingAttachments()
      this.dialogVisible = true
    },
    resetForm() {
      this.form = emptyForm()
      this.clearPendingAttachments()
      if (this.$refs.todoForm) {
        this.$refs.todoForm.clearValidate()
      }
    },
    handlePendingAttachmentChange(uploadFile) {
      if (uploadFile && uploadFile.raw) this.addPendingAttachment(uploadFile.raw)
      this.$nextTick(() => {
        if (this.$refs.pendingAttachmentUpload) this.$refs.pendingAttachmentUpload.clearFiles()
      })
    },
    handleTodoPaste(event) {
      const clipboard = event && event.clipboardData
      if (!clipboard || !clipboard.items) return
      const images = Array.from(clipboard.items)
        .filter(item => item.kind === 'file' && String(item.type || '').startsWith('image/'))
        .map(item => item.getAsFile())
        .filter(Boolean)
      if (!images.length) return
      event.preventDefault()
      images.forEach((file, index) => {
        const extension = String(file.type || '').split('/')[1] || 'png'
        let namedFile = file
        if (!file.name || file.name === 'image.png') {
          const name = `粘贴图片-${dayjs().format('YYYYMMDD-HHmmss')}${images.length > 1 ? `-${index + 1}` : ''}.${extension}`
          try {
            namedFile = new File([file], name, { type: file.type, lastModified: Date.now() })
          } catch (error) {
            // 老浏览器不支持重新命名 File 时仍可上传原始剪贴板文件。
          }
        }
        this.addPendingAttachment(namedFile)
      })
      this.$message.success(`已粘贴 ${images.length} 张图片`)
    },
    addPendingAttachment(file) {
      if (!file) return
      if (file.size > 20 * 1024 * 1024) {
        this.$message.error(`${file.name || '附件'} 超过20MB，无法上传`)
        return
      }
      const isImage = String(file.type || '').startsWith('image/')
      this.pendingAttachments.push({
        uid: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        file,
        name: file.name || '剪贴板图片',
        size: file.size || 0,
        previewUrl: isImage ? URL.createObjectURL(file) : ''
      })
    },
    removePendingAttachment(uid) {
      const index = this.pendingAttachments.findIndex(item => item.uid === uid)
      if (index < 0) return
      const attachment = this.pendingAttachments[index]
      if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl)
      this.pendingAttachments.splice(index, 1)
    },
    clearPendingAttachments() {
      this.pendingAttachments.forEach(item => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
      this.pendingAttachments = []
    },
    async uploadPendingFiles(taskId) {
      const pending = [...this.pendingAttachments]
      if (!pending.length) return 0
      const results = await Promise.allSettled(
        pending.map(item => uploadTodoAttachment(taskId, item.file))
      )
      let successCount = 0
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          successCount += 1
          this.removePendingAttachment(pending[index].uid)
        }
      })
      return successCount
    },
    saveTodo() {
      this.$refs.todoForm.validate(async valid => {
        if (!valid) return
        this.saving = true
        try {
          const payload = {
            content: this.form.content,
            dealContent: this.form.dealContent,
            priority: this.form.priority,
            status: this.form.status,
            dealUserId: this.form.dealUserId,
            dueTime: this.form.dueTime
          }
          if (this.form.id) {
            const taskId = this.form.id
            await updateTodo(taskId, payload)
            const attachmentTotal = this.pendingAttachments.length
            const uploaded = await this.uploadPendingFiles(taskId)
            if (this.pendingAttachments.length) {
              this.$message.warning(`待办已更新，${uploaded}/${attachmentTotal} 个附件上传成功，可直接重试保存剩余附件`)
              return
            }
            this.$message.success(attachmentTotal ? `待办已更新，已上传 ${uploaded} 个附件` : '待办事项已更新')
          } else {
            const res = await createTodo(payload)
            const created = res.data || {}
            const taskId = created.id
            const attachmentTotal = this.pendingAttachments.length
            if (attachmentTotal && !taskId) throw new Error('创建成功但未返回待办ID，附件无法上传')
            this.form.id = taskId
            const uploaded = await this.uploadPendingFiles(taskId)
            if (this.pendingAttachments.length) {
              this.$message.warning(`待办已创建，${uploaded}/${attachmentTotal} 个附件上传成功，可直接重试保存剩余附件`)
              await this.loadData(true)
              this.refreshHeaderTodoCount()
              return
            }
            this.$message.success(attachmentTotal ? `待办已创建，已上传 ${uploaded} 个附件` : '待办事项已创建')
          }
          this.dialogVisible = false
          await this.loadData(true)
          this.refreshHeaderTodoCount()
        } catch (error) {
          this.$message.error(this.form.id ? '更新失败' : '创建失败')
        } finally {
          this.saving = false
        }
      })
    },
    async changeStatus(todo, status) {
      try {
        await updateTodoStatus(todo.id, status)
        this.$message.success('状态已更新')
        await this.loadData(true)
        this.refreshHeaderTodoCount()
      } catch (error) {
        this.$message.error('状态更新失败')
      }
    },
    toggleComplete(todo) {
      if (todo.sourceType === 'stock_mapping') return
      this.changeStatus(todo, todo.status === 2 ? 0 : 2)
    },
    async syncStockMappings() {
      this.syncingMappings = true
      try {
        const res = await syncStockMappingTodos(false)
        const data = res.data || {}
        const message = `映射同步完成：发现 ${data.candidateCount || 0}，新增待审核 ${data.createdCount || 0}`
        if (data.errors && data.errors.length) {
          this.$message.warning(`${message}，${data.errors.length} 条异常`)
        } else {
          this.$message.success(message)
        }
        await this.loadData(true)
      } catch (error) {
        this.$message.error('库存映射同步失败')
      } finally {
        this.syncingMappings = false
      }
    },
    reviewMapping(todo, approved) {
      const action = approved ? '通过' : '驳回'
      const message = approved
        ? '通过后会立即写入正式库存映射，确定继续吗？'
        : '驳回后该候选不会写入库存映射，确定继续吗？'
      this.$confirm(message, `${action}库存映射`, {
        confirmButtonText: action,
        cancelButtonText: '取消',
        type: approved ? 'warning' : 'info'
      }).then(async () => {
        this.reviewingTaskId = todo.id
        try {
          await reviewStockMappingTodo(todo.id, approved)
          this.$message.success(`库存映射已${action}`)
          await this.loadData(true)
          this.refreshHeaderTodoCount()
        } catch (error) {
          this.$message.error(`库存映射${action}失败`)
        } finally {
          this.reviewingTaskId = null
        }
      }).catch(() => {})
    },
    async syncRefunds() {
      this.syncingRefunds = true
      try {
        const res = await syncShopeeRefundTodos(false)
        const data = res.data || {}
        const message = `同步完成：新增 ${data.createdCount || 0}，更新 ${data.updatedCount || 0}`
        if (data.errors && data.errors.length) {
          this.$message.warning(`${message}，${data.errors.length} 个店铺失败`)
        } else {
          this.$message.success(message)
        }
        await this.loadData(true)
        this.refreshHeaderTodoCount()
      } catch (error) {
        this.$message.error('Shopee退款同步失败')
      } finally {
        this.syncingRefunds = false
      }
    },
    confirmDelete(todo) {
      this.$confirm(`确定删除“${todo.content}”吗？`, '删除待办', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(async () => {
        try {
          await deleteTodo(todo.id)
          this.$message.success('待办事项已删除')
          if (this.todos.length === 1 && this.pagination.currentPage > 1) {
            this.pagination.currentPage -= 1
          }
          await this.loadData(true)
          this.refreshHeaderTodoCount()
        } catch (error) {
          this.$message.error('删除失败')
        }
      }).catch(() => {})
    },
    refreshHeaderTodoCount() {
      this.$root.$emit('todo-count-refresh')
    },
    priorityLabel(priority) {
      return ['低', '普通', '高'][priority] || '普通'
    },
    priorityType(priority) {
      return ['info', '', 'danger'][priority] || ''
    },
    statusLabel(status) {
      return ['待处理', '进行中', '已完成'][status] || '待处理'
    },
    sourceStatusLabel(status) {
      const labels = {
        REQUESTED: '待卖家处理',
        PROCESSING: '处理中',
        ACCEPTED: '已接受退款',
        JUDGING: '平台判定中',
        SELLER_DISPUTE: '卖家申诉中',
        REFUND_PAID: '退款已完成',
        CANCELLED: '退款已取消',
        CANCELED: '退款已取消',
        CLOSED: '已关闭',
        COMPLETED: '已完成',
        PENDING_REVIEW: '待审核',
        APPROVED: '已通过',
        REJECTED: '已驳回'
      }
      return labels[status] || status
    },
    mappingReviewType(status) {
      return status === 'APPROVED' ? 'success' : (status === 'REJECTED' ? 'danger' : 'warning')
    },
    formatDate(value) {
      return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : ''
    },
    isOverdue(todo) {
      return todo.status !== 2 && todo.dueTime && dayjs(todo.dueTime).isBefore(dayjs())
    }
  }
}
</script>

<style lang="less" scoped>
.todo-page {
  min-height: calc(100vh - 120px);
  padding: 24px;
  color: #263238;
  background: #f4f6f8;
}

.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}

.page-heading h2 {
  display: inline-block;
  margin: 0 12px 0 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 0;
}

.heading-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.heading-count {
  color: #7b8794;
  font-size: 13px;
}

.summary-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(110px, 1fr));
  margin-bottom: 16px;
  background: #fff;
  border: 1px solid #dfe4e8;
  border-radius: 6px;
}

.summary-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 68px;
  padding: 0 20px;
  border-right: 1px solid #edf0f2;
}

.summary-item:last-child {
  border-right: 0;
}

.summary-label {
  color: #66727d;
  font-size: 13px;
}

.summary-value {
  font-size: 24px;
  font-weight: 600;
  color: #263238;
}

.summary-value.pending { color: #d48806; }
.summary-value.progress { color: #1677a5; }
.summary-value.done { color: #2f855a; }
.summary-value.late { color: #c2413b; }

.filter-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: #fff;
  border: 1px solid #dfe4e8;
  border-bottom: 0;
  border-radius: 6px 6px 0 0;
}

.keyword-input {
  width: 260px;
}

.compact-select {
  width: 142px;
}

.assignee-filter {
  width: 150px;
}

.refresh-button {
  flex: 0 0 40px;
}

.todo-list {
  min-height: 280px;
  background: #fff;
  border: 1px solid #dfe4e8;
  border-radius: 0 0 6px 6px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 280px;
  color: #909ba5;
  font-size: 13px;
}

.empty-state i {
  margin-bottom: 12px;
  color: #bcc5cc;
  font-size: 42px;
}

.list-header,
.todo-row {
  display: grid;
  grid-template-columns: 42px minmax(240px, 1fr) 130px 90px 118px 185px 128px;
  align-items: center;
  column-gap: 14px;
}

.list-header {
  min-height: 42px;
  padding: 0 16px;
  color: #73808c;
  font-size: 12px;
  font-weight: 600;
  background: #fafbfc;
  border-bottom: 1px solid #e7ebee;
}

.todo-row {
  min-height: 76px;
  padding: 10px 16px;
  border-bottom: 1px solid #edf0f2;
  transition: background-color .15s ease;
}

.todo-row:last-child {
  border-bottom: 0;
}

.todo-row:hover {
  background: #fafcfd;
}

.todo-row.overdue {
  box-shadow: inset 3px 0 0 #d85b54;
}

.todo-row.mapping-conflict {
  background: #fff8f7;
  box-shadow: inset 4px 0 0 #e5484d;
}

.complete-button {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 2px solid #aeb8c2;
}

.complete-button.checked {
  color: #fff;
  background: #2f855a;
  border-color: #2f855a;
}

.todo-content {
  min-width: 0;
}

.todo-title {
  overflow: hidden;
  color: #24313a;
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.title-line .todo-title {
  min-width: 0;
}

.source-reference {
  display: flex;
  gap: 12px;
  margin-top: 3px;
  color: #b26a00;
  font-size: 11px;
}

.todo-description {
  overflow: hidden;
  margin-top: 2px;
  color: #7b8794;
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.todo-description.mapping-description {
  display: -webkit-box;
  overflow: hidden;
  white-space: pre-line;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
}

.todo-description.jd-packing-description {
  overflow: visible;
  white-space: pre-line;
}

.refund-customer-message {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 7px;
  padding: 7px 9px;
  color: #744912;
  font-size: 12px;
  line-height: 18px;
  background: #fff7e8;
  border: 1px solid #f4d59d;
  border-radius: 6px;
}

.refund-customer-message strong {
  flex: 0 0 auto;
  color: #c8740c;
}

.refund-evidence-label {
  margin-top: 8px;
  color: #8a5b1c;
  font-size: 11px;
  font-weight: 600;
}

.todo-inline-attachments {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 7px;
}

.todo-inline-image {
  width: 76px;
  height: 76px;
  overflow: hidden;
  background: #f1f4f6;
  border: 1px solid #dfe5e9;
  border-radius: 6px;
}

.todo-inline-file {
  max-width: 220px;
  padding: 5px 9px;
  overflow: hidden;
  color: #53616c;
  font-size: 12px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  background: #f7f9fa;
  border: 1px solid #dfe5e9;
  border-radius: 5px;
}

.todo-inline-file:hover {
  color: #1677a5;
  border-color: #8dc9df;
}

.todo-inline-file.image-placeholder {
  width: 76px;
  height: 76px;
  white-space: normal;
}

.mapping-reference {
  color: #2f855a;
}

.mapping-conflict-alert {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 7px;
  padding: 7px 10px;
  color: #b42318;
  font-size: 12px;
  line-height: 18px;
  background: #fff0ee;
  border: 1px solid #ffccc7;
  border-radius: 5px;
}

.mapping-conflict-alert i {
  margin-top: 2px;
}

.mapping-compare {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
  align-items: stretch;
  gap: 8px;
  margin-top: 7px;
}

.mapping-side {
  display: flex;
  gap: 10px;
  min-width: 0;
  padding: 8px;
  background: #f8fafb;
  border: 1px solid #dde5ea;
  border-radius: 6px;
}

.stock-side {
  background: #f5fbf7;
  border-color: #cfe7d7;
}

.mapping-image {
  flex: 0 0 58px;
  width: 58px;
  height: 58px;
  overflow: hidden;
  background: #eef2f4;
  border-radius: 5px;
}

.mapping-image-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #aab4bc;
  font-size: 22px;
}

.mapping-side-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  color: #53616c;
  line-height: 17px;
}

.mapping-side-info strong {
  color: #27343d;
  font-size: 12px;
}

.mapping-side-info small {
  color: #71808c;
  font-size: 11px;
}

.mapping-sku {
  overflow: hidden;
  color: #2c3e4b;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mapping-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #409eff;
  font-size: 18px;
}

.completed .todo-title {
  color: #8a949d;
  text-decoration: line-through;
}

.completed .todo-description {
  color: #a2aab1;
}

.status-select {
  width: 98px;
}

.assignee-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: #52616d;
  font-size: 12px;
}

.assignee-avatar {
  display: inline-flex;
  flex: 0 0 26px;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  color: #1677a5;
  font-weight: 600;
  background: #e6f4fb;
  border-radius: 50%;
}

.assignee-avatar img,
.comment-avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.inline-person-avatar {
  width: 18px;
  height: 18px;
  margin-right: 4px;
  border-radius: 50%;
  object-fit: cover;
  vertical-align: middle;
}

.log-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}

.staff-code {
  float: right;
  margin-left: 20px;
  color: #a0a9b1;
}

.due-cell {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #52616d;
  font-size: 12px;
  white-space: nowrap;
}

.due-cell em {
  color: #c2413b;
  font-style: normal;
  font-weight: 600;
}

.muted {
  color: #a0a9b1;
}

.action-cell {
  display: flex;
  gap: 8px;
}

.action-cell .el-button {
  width: 32px;
  height: 32px;
  padding: 0;
  margin: 0;
}

.reviewed-label {
  color: #7b8794;
  font-size: 12px;
  white-space: nowrap;
}

.mobile-meta {
  display: none;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
  padding: 16px 0 0;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.form-grid .el-select,
.todo-dialog .el-date-editor {
  width: 100%;
}

.todo-attachment-form-item {
  margin-bottom: 0;
}

.todo-attachment-drop {
  width: 100%;
}

/deep/ .todo-attachment-drop .el-upload,
/deep/ .todo-attachment-drop .el-upload-dragger {
  width: 100%;
}

/deep/ .todo-attachment-drop .el-upload-dragger {
  height: 108px;
  padding-top: 14px;
  background: #fafcfd;
}

/deep/ .todo-attachment-drop .el-icon-upload {
  margin: 0 0 3px;
  font-size: 42px;
  line-height: 48px;
}

.attachment-paste-tip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  margin-top: 7px;
  color: #7c8993;
  line-height: 22px;
}

.attachment-paste-tip i {
  color: #409eff;
  font-size: 15px;
}

.pending-attachment-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.pending-attachment-item {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 7px;
  background: #f7f9fa;
  border: 1px solid #e7ebee;
  border-radius: 6px;
}

.pending-attachment-item .el-image,
.pending-file-icon {
  display: flex;
  width: 42px;
  height: 42px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: #6b7c89;
  background: #eaf0f4;
  border-radius: 4px;
  font-size: 22px;
}

.pending-file-info {
  display: flex;
  min-width: 0;
  flex-direction: column;
  line-height: 19px;
}

.pending-file-info strong {
  overflow: hidden;
  color: #3d4b55;
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pending-file-info span {
  color: #909ba4;
  font-size: 11px;
}

.pending-attachment-item .el-button {
  padding: 4px;
}

/deep/ .todo-dialog {
  max-width: calc(100vw - 32px);
  border-radius: 6px;
}

/deep/ .todo-dialog .el-dialog__body {
  max-height: 72vh;
  overflow-y: auto;
}

/deep/ .collaboration-dialog {
  max-width: calc(100vw - 32px);
  border-radius: 8px;
}

.collaboration-body {
  min-height: 360px;
}

.collaboration-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid #edf0f2;
}

.collaboration-heading strong {
  color: #263238;
  font-size: 16px;
}

.collaboration-meta {
  margin-top: 6px;
  color: #7b8794;
  font-size: 12px;
}

.followers-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 48px;
}

.section-label {
  margin-right: 4px;
  color: #596773;
  font-size: 12px;
  font-weight: 600;
}

.comment-compose {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 18px;
}

.comment-list,
.attachment-list,
.log-list {
  max-height: 360px;
  overflow-y: auto;
}

.comment-item {
  display: grid;
  grid-template-columns: 34px 1fr;
  gap: 10px;
  padding: 13px 0;
  border-bottom: 1px solid #edf0f2;
}

.comment-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: #1677a5;
  font-weight: 600;
  background: #e6f4fb;
  border-radius: 50%;
}

.comment-author {
  display: flex;
  justify-content: space-between;
  color: #7b8794;
  font-size: 11px;
}

.comment-author strong {
  color: #34434e;
  font-size: 13px;
}

.comment-content {
  margin-top: 6px;
  color: #45545f;
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  word-break: break-word;
}

.attachment-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  color: #909ba5;
  font-size: 11px;
}

.attachment-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 8px;
  border-bottom: 1px solid #edf0f2;
}

.attachment-item > i {
  color: #409eff;
  font-size: 22px;
}

.attachment-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.attachment-info strong {
  overflow: hidden;
  color: #34434e;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-info span,
.log-item span {
  margin-top: 3px;
  color: #909ba5;
  font-size: 11px;
}

.attachment-delete {
  color: #e5484d;
}

.log-item {
  position: relative;
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: 8px;
  padding: 10px 0;
  color: #53616c;
  font-size: 13px;
}

.log-item:not(:last-child)::before {
  position: absolute;
  top: 22px;
  bottom: -8px;
  left: 12px;
  width: 1px;
  content: '';
  background: #dfe5e9;
}

.log-dot {
  z-index: 1;
  width: 11px;
  height: 11px;
  margin-top: 4px !important;
  background: #409eff;
  border: 2px solid #eaf4ff;
  border-radius: 50%;
}

.collaboration-empty {
  padding: 60px 0;
  color: #a0a9b1;
  text-align: center;
}

@media (max-width: 1100px) {
  .filter-bar {
    flex-wrap: wrap;
  }

  .keyword-input {
    width: 100%;
  }

  .list-header,
  .todo-row {
    grid-template-columns: 42px minmax(210px, 1fr) 120px 86px 110px 128px;
  }

  .list-header span:nth-child(6),
  .due-cell {
    display: none;
  }
}

@media (max-width: 760px) {
  .todo-page {
    padding: 14px;
  }

  .page-heading {
    align-items: flex-start;
    gap: 10px;
  }

  .heading-actions {
    flex-direction: column-reverse;
  }

  .heading-actions .el-button {
    margin: 0;
  }

  .summary-strip {
    grid-template-columns: repeat(2, 1fr);
  }

  .summary-item {
    min-height: 58px;
    padding: 0 14px;
    border-bottom: 1px solid #edf0f2;
  }

  .summary-item:nth-child(2n) {
    border-right: 0;
  }

  .summary-item:last-child {
    border-bottom: 0;
  }

  .filter-bar .el-radio-group {
    display: flex;
    width: 100%;
  }

  .filter-bar /deep/ .el-radio-button {
    flex: 1;
  }

  .filter-bar /deep/ .el-radio-button__inner {
    width: 100%;
    padding: 9px 6px;
  }

  .compact-select {
    flex: 1;
    min-width: 120px;
  }

  .list-header {
    display: none;
  }

  .todo-row {
    grid-template-columns: 34px minmax(0, 1fr) 82px;
    gap: 8px;
    min-height: 88px;
    padding: 12px;
  }

  .desktop-cell {
    display: none;
  }

  .mobile-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 5px;
    color: #7b8794;
    font-size: 11px;
  }

  .mapping-compare {
    grid-template-columns: 1fr;
  }

  .mapping-arrow {
    height: 18px;
    transform: rotate(90deg);
  }

  .pagination-bar {
    overflow-x: auto;
    justify-content: flex-start;
  }

  .form-grid {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .pending-attachment-list {
    grid-template-columns: 1fr;
  }

  .comment-compose {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
