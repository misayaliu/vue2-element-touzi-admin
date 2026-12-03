<template>
  <div class="chat-page">
    <header class="page-toolbar">
      <div class="title-block">
        <h2>智能客服</h2>
        <span>{{ total }} 个会话</span>
      </div>
      <div class="toolbar-actions">
        <el-button icon="el-icon-data-analysis" @click="openStats">回复效果</el-button>
        <el-button icon="el-icon-setting" @click="openConfig('agent')">Agent 配置</el-button>
        <el-button type="primary" icon="el-icon-refresh" :loading="syncing" @click="syncMessages">
          同步 {{ activePlatformName }} 消息
        </el-button>
      </div>
    </header>

    <main class="chat-workbench">
      <section class="conversation-panel">
        <div class="conversation-filters">
          <el-input
            v-model.trim="filters.keyword"
            clearable
            prefix-icon="el-icon-search"
            placeholder="搜索订单、客户或聊天记录"
            @input="handleSearchInput"
            @clear="searchConversations"
            @keyup.enter.native="searchConversations"
          />
          <div class="filter-row">
            <el-select v-model="filters.platform" placeholder="平台" @change="handlePlatformChange">
              <el-option label="全部平台" value="ALL" />
              <el-option v-for="item in platforms" :key="item.platformCode" :label="item.displayName" :value="item.platformCode" />
            </el-select>
            <el-select v-model="filters.accountKey" clearable :disabled="filters.platform === 'ALL'" placeholder="全部账号" @change="handleAccountChange">
              <el-option v-for="account in accounts" :key="account.accountId" :label="account.displayName" :value="account.accountId" />
            </el-select>
            <el-checkbox v-model="filters.unreadOnly" @change="loadConversations">仅未读</el-checkbox>
            <el-checkbox v-model="filters.involvedByMe" @change="handleParticipationFilterChange">我参与的</el-checkbox>
            <el-checkbox v-model="filters.markedOnly" @change="loadConversations">只看标记</el-checkbox>
          </div>
        </div>

        <div
          v-if="loadingContacts || contactSearchError || visibleContactCandidates.length"
          class="contact-search-results"
        >
          <div class="contact-search-title">
            <strong>按订单号找到的客户</strong>
            <span v-if="loadingContacts"><i class="el-icon-loading" /> 正在查找</span>
          </div>
          <el-alert
            v-if="contactSearchError"
            :title="contactSearchError"
            type="error"
            :closable="false"
            show-icon
          >
            <el-button size="mini" @click="searchOrderContacts">重试订单查询</el-button>
          </el-alert>
          <div
            v-for="item in visibleContactCandidates"
            :key="contactCandidateKey(item)"
            class="contact-search-card"
          >
            <span :class="['platform-logo', `platform-${String(item.platform || '').toLowerCase()}`]">
              <img :src="platformLogo(item.platform)" :alt="item.platform || '平台'">
            </span>
            <div class="contact-search-copy">
              <strong>{{ item.customerName || '未记录昵称' }}</strong>
              <span>{{ item.platform }} · 店铺 {{ item.accountKey }}</span>
              <small>订单：{{ item.orderSn || '-' }}</small>
              <small v-if="item.unavailableReason" class="contact-unavailable">{{ item.unavailableReason }}</small>
            </div>
            <el-button
              type="primary"
              size="mini"
              :disabled="!!item.unavailableReason || !!openingContactKey"
              :loading="openingContactKey === contactCandidateKey(item)"
              @click="openContactConversation(item)"
            >{{ item.conversationId ? '打开对话' : '联系买家' }}</el-button>
          </div>
        </div>

        <el-alert v-if="conversationSearchError" class="contact-search-results" type="error"
          :title="conversationSearchError" :closable="false" show-icon>
          <el-button size="mini" @click="loadConversations()">重试会话搜索</el-button>
        </el-alert>
        <div class="conversation-list" v-loading="loadingConversations">
          <button
            v-for="item in conversations"
            :key="item.id"
            :class="['conversation-item', { active: activeConversation && activeConversation.id === item.id }]"
            @click="selectConversation(item)"
          >
            <span :class="['platform-logo', `platform-${String(item.platform || '').toLowerCase()}`]">
              <img :src="platformLogo(item.platform)" :alt="item.platform || '平台'">
            </span>
            <span class="avatar">
              <img v-if="item.customerAvatar" :src="item.customerAvatar" alt="">
              <span v-else>{{ avatarText(item.customerName) }}</span>
            </span>
            <span class="conversation-copy">
              <span class="conversation-line">
                <strong>{{ item.customerName || '未知客户' }}</strong>
                <span class="conversation-title-meta"><el-tag v-if="item.chatMarked" size="mini" type="warning">★ 待确认</el-tag><time>{{ shortTime(item.lastMessageTime) }}</time></span>
              </span>
              <span class="conversation-line secondary">
                <span>{{ conversationMessagePreview(item) }}</span>
                <el-badge v-if="item.unreadCount" :value="item.unreadCount" :max="99" />
              </span>
              <small>{{ conversationShopName(item) }}</small>
              <span v-if="item.customerTags && item.customerTags.length" class="conversation-customer-tags">
                <b v-for="tag in item.customerTags.slice(0, 3)" :key="tag" :class="customerTagClass(tag)">{{ tag }}</b>
              </span>
            </span>
          </button>
          <div v-if="!conversations.length && !loadingConversations && !loadingContacts && !visibleContactCandidates.length && !contactSearchError && !conversationSearchError" class="panel-empty">
            <i class="el-icon-chat-dot-round" />
            <span>{{ filters.keyword ? '未找到已有会话或可联系的订单客户' : '暂无本地会话，请先同步消息' }}</span>
          </div>
        </div>

        <div v-if="total > pageSize" class="conversation-pagination">
          <el-pagination
            small
            layout="prev, pager, next"
            :current-page="pageNum"
            :page-size="pageSize"
            :total="total"
            @current-change="changePage"
          />
        </div>
      </section>

      <section
        v-loading="switchingConversation"
        element-loading-text="正在切换客户会话..."
        class="message-panel"
      >
        <template v-if="activeConversation">
          <div class="message-header">
            <div>
              <strong>{{ activeConversation.customerName || '未知客户' }}</strong>
              <span>{{ conversationShopName(activeConversation) }} · {{ activeConversation.unreadCount || 0 }} 条未读</span>
              <span v-if="activeConversation.customerTags && activeConversation.customerTags.length" class="header-customer-tags">
                <b v-for="tag in activeConversation.customerTags" :key="tag" :class="customerTagClass(tag)">{{ tag }}</b>
              </span>
            </div>
            <div class="message-header-actions">
              <el-button size="small" :type="activeConversation.chatMarked ? 'warning' : 'default'" icon="el-icon-star-off" :loading="markingConversation" @click="toggleConversationMark">
                {{ activeConversation.chatMarked ? '已标记' : '标记聊天' }}
              </el-button>
              <el-button size="small" :type="reshipMark ? 'danger' : 'default'" icon="el-icon-warning-outline" @click="openReshipMarkDialog">
                {{ reshipMark ? '补发已标记' : '补发标记' }}
              </el-button>
              <el-button size="small" icon="el-icon-user" @click="openCustomerProfile">
                客户画像
              </el-button>
              <el-tag size="small" :type="riskTagType(customerProfile.riskLevel)">
                {{ riskLevelLabel(customerProfile.riskLevel) }}
              </el-tag>
              <el-button size="small" icon="el-icon-shopping-bag-2" @click="openOrderHistory">
                历史订单{{ customerOrders.length ? ` (${customerOrders.length})` : '' }}
              </el-button>
              <el-tag size="small" :type="modeTagType(agentConfig.participationLevel)">
                {{ modeLabel(agentConfig.participationLevel) }}
              </el-tag>
            </div>
          </div>

          <div ref="messageBody" class="message-body" v-loading="loadingMessages">
            <div
              v-for="message in messages"
              :key="message.id"
              :data-message-id="message.messageId"
              :class="['message-row', { notification: isNotification(message), 'quote-highlight': highlightedMessageId === message.messageId }, message.direction === 'OUTBOUND' ? 'outbound' : 'inbound']"
            >
              <div v-if="isNotification(message)" class="system-notification">
                <i class="el-icon-info" />
                <span>{{ notificationText(message) }}</span>
                <time>{{ formatTime(message.platformCreatedTime) }}</time>
              </div>
              <div v-else class="message-bubble">
                <div
                  v-if="messageQuotedInfo(message)"
                  class="message-quoted-card"
                  role="button"
                  tabindex="0"
                  @click="scrollToQuotedMessage(messageQuotedInfo(message))"
                  @keydown.enter="scrollToQuotedMessage(messageQuotedInfo(message))"
                >
                  <strong>引用 · {{ messageQuotedInfo(message).sender }}</strong>
                  <span>{{ messageQuotedInfo(message).text }}</span>
                </div>
                <div v-if="richMessage(message)" :class="['rich-message', { 'video-message': richMessage(message).videoUrl }]">
                  <el-image
                    v-if="richMessage(message).imageUrl"
                    class="message-rich-image"
                    :src="richMessage(message).imageUrl"
                    :alt="richMessage(message).label"
                    :preview-src-list="[richMessage(message).imageUrl]"
                    fit="contain"
                  />
                  <video
                    v-if="richMessage(message).videoUrl"
                    :src="richMessage(message).videoUrl"
                    controls
                    playsinline
                    preload="metadata"
                  >当前浏览器无法播放该视频</video>
                  <div v-if="!richMessage(message).hideCopy" class="rich-message-copy">
                    <strong>{{ richMessage(message).label }}</strong>
                    <b v-if="richMessage(message).priceText" class="product-price">{{ richMessage(message).priceText }}</b>
                    <span v-if="richMessage(message).detail">{{ richMessage(message).detail }}</span>
                    <span v-if="richMessage(message).meta">{{ richMessage(message).meta }}</span>
                    <a v-if="richMessage(message).itemId" href="#" @click.prevent="openProductDetail({ itemId: richMessage(message).itemId, itemUrl: richMessage(message).url })">预览商品</a>
                    <a v-if="richMessage(message).url" :href="richMessage(message).url" target="_blank" rel="noopener noreferrer">
                      {{ richMessage(message).linkLabel || '查看详情' }}
                    </a>
                  </div>
                </div>
                <div v-else-if="displayMessageText(message)" class="message-text">{{ displayMessageText(message) }}</div>
                <div v-else class="message-placeholder">{{ messageTypeLabel(message.messageType) }}</div>
                <a
                  v-if="message.direction === 'INBOUND' && richMessage(message) && richMessage(message).imageUrl"
                  class="message-image-save"
                  :href="richMessage(message).imageUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                >保存客户图片</a>
                <div v-if="canTranslateMessage(message)" class="message-translation-actions">
                  <el-button
                    type="text"
                    size="mini"
                    icon="el-icon-sort"
                    :loading="isTranslatingMessage(message)"
                    @click="translateMessageToChinese(message)"
                  >{{ messageChineseTranslation(message) ? '重新翻译' : '翻译中文' }}</el-button>
                </div>
                <div v-if="messageChineseTranslation(message)" class="message-chinese-translation">
                  <strong>中文翻译</strong>
                  <span>{{ messageChineseTranslation(message) }}</span>
                </div>
                <div class="message-bubble-footer">
                  <el-button
                    v-if="canQuoteMessage(message)"
                    class="message-quote-button"
                    type="text"
                    size="mini"
                    icon="el-icon-chat-line-square"
                    @click="quoteMessage(message)"
                  >引用回复</el-button>
                  <time>{{ formatTime(message.platformCreatedTime) }}</time>
                </div>
              </div>
              <div v-if="!isNotification(message) && message.direction === 'OUTBOUND'" class="message-operator">
                <img v-if="message.operatorAvatar" :src="message.operatorAvatar" :alt="message.operatorName || '客服'">
                <span v-else>{{ avatarText(message.operatorName || '客服') }}</span>
                <small>{{ message.operatorName || '客服' }}</small>
              </div>
            </div>
            <div v-if="!messages.length && !loadingMessages" class="panel-empty compact">
              <span>该会话暂无已同步消息</span>
            </div>
          </div>

          <div class="composer">
            <div v-if="quotedMessage" class="composer-quoted-card">
              <div>
                <strong>正在引用 · {{ quotedMessage.sender }}</strong>
                <span>{{ quotedMessage.text }}</span>
              </div>
              <el-button type="text" icon="el-icon-close" aria-label="取消引用" @click="cancelQuote" />
            </div>
            <el-input
              ref="manualReplyInput"
              v-model="manualReply"
              type="textarea"
              :rows="3"
              maxlength="1000"
              resize="none"
              placeholder="输入人工回复（可直接粘贴图片）"
              @keydown.ctrl.enter.native="sendManualReply"
              @paste.native="handleReplyPaste"
            />
            <div v-if="pendingImage" class="composer-media-preview">
              <el-image
                :src="pendingImage.previewUrl"
                fit="cover"
                :preview-src-list="[pendingImage.previewUrl]"
              />
              <div class="composer-media-copy">
                <strong>{{ pendingImage.file.name }}</strong>
                <span>{{ formatFileSize(pendingImage.file.size) }} · 发送到当前客户</span>
              </div>
              <div class="composer-media-actions">
                <el-button size="mini" :disabled="sendingImage || sendingVideo" @click="clearPendingImage">取消</el-button>
                <el-button type="primary" size="mini" :loading="sendingImage" @click="sendPendingImage">发送图片</el-button>
              </div>
            </div>
            <div v-if="pendingVideo" class="composer-media-preview video-preview">
              <video :src="pendingVideo.previewUrl" muted playsinline preload="metadata" />
              <div class="composer-media-copy">
                <strong>{{ pendingVideo.file.name }}</strong>
                <span>{{ formatFileSize(pendingVideo.file.size) }} · {{ pendingVideo.duration ? formatVideoDuration(pendingVideo.duration) : '未读取时长' }} · 发送到当前客户</span>
              </div>
              <div class="composer-media-actions">
                <el-button size="mini" :disabled="sendingVideo || sendingImage" @click="clearPendingVideo">取消</el-button>
                <el-button type="primary" size="mini" :loading="sendingVideo" @click="sendPendingVideo">发送视频</el-button>
              </div>
            </div>
            <div class="composer-footer">
              <div class="composer-tools">
                <input
                  ref="chatImageInput"
                  class="chat-media-input"
                  type="file"
                  :accept="imageAccept"
                  @change="handleImageSelected"
                >
                <el-button
                  size="small"
                  icon="el-icon-picture-outline"
                  :disabled="!canSendImage || sendingImage || sendingVideo"
                  @click="openImagePicker"
                >图片</el-button>
                <input
                  v-if="canUseVideo"
                  ref="chatVideoInput"
                  class="chat-media-input"
                  type="file"
                  accept="video/mp4,.mp4"
                  @change="handleVideoSelected"
                >
                <el-button
                  v-if="canUseVideo"
                  size="small"
                  icon="el-icon-video-camera"
                  :title="videoSendUnavailableReason"
                  :disabled="!canSendVideo || sendingVideo || sendingImage"
                  @click="openVideoPicker"
                >视频</el-button>
                <el-button
                  v-if="canUseVideo"
                  size="small"
                  icon="el-icon-folder-opened"
                  :disabled="!activeConversation || sendingVideo || sendingImage"
                  @click="openVideoLibrary"
                >视频库</el-button>
                <el-popover v-model="emojiPopoverVisible" placement="top-start" width="360" trigger="click" popper-class="chat-emoji-popover">
                  <el-tabs v-model="emojiTab" class="emoji-tabs">
                    <el-tab-pane label="普通表情" name="unicode">
                      <div class="emoji-picker" role="list" aria-label="常用表情">
                        <button
                          v-for="emoji in emojis"
                          :key="emoji"
                          type="button"
                          :title="`插入 ${emoji}`"
                          @click="insertEmoji(emoji)"
                        >{{ emoji }}</button>
                      </div>
                    </el-tab-pane>
                    <el-tab-pane label="Shopee贴纸" name="shopee" :disabled="!activeConversation || activeConversation.platform !== 'SHOPEE'">
                      <div v-loading="loadingStickers" class="shopee-sticker-picker">
                        <button
                          v-for="sticker in shopeeStickers"
                          :key="`${sticker.stickerPackageId}:${sticker.stickerId}`"
                          type="button"
                          :disabled="!!sendingStickerKey"
                          :title="`${sticker.market || 'Shopee'} · ${sticker.stickerPackageId}/${sticker.stickerId}`"
                          @click="sendShopeeSticker(sticker)"
                        >
                          <img :src="sticker.imageUrl" alt="Shopee贴纸" @error="hideBrokenImage">
                          <i v-if="sendingStickerKey === `${sticker.stickerPackageId}:${sticker.stickerId}`" class="el-icon-loading" />
                        </button>
                        <span v-if="!loadingStickers && !shopeeStickers.length" class="sticker-empty">当前站点暂无已同步贴纸</span>
                      </div>
                    </el-tab-pane>
                  </el-tabs>
                  <el-button slot="reference" size="small" icon="el-icon-s-opportunity">表情</el-button>
                </el-popover>
                <el-popover
                  v-model="voucherPopoverVisible"
                  placement="top-start"
                  width="340"
                  trigger="click"
                  popper-class="chat-voucher-popover"
                  @show="openVoucherPicker"
                >
                  <div v-loading="loadingVouchers" class="voucher-picker">
                    <div class="voucher-picker-header">
                      <strong>{{ activeConversation && activeConversation.platform === 'TIKTOK' ? 'TikTok 店铺优惠券' : '补发优惠券' }}</strong>
                      <el-button
                        v-if="activeConversation && activeConversation.platform === 'SHOPEE'"
                        type="text"
                        icon="el-icon-plus"
                        @click="openVoucherDialog"
                      >创建补发券</el-button>
                      <span v-else class="voucher-picker-actions">
                        <el-button type="text" icon="el-icon-plus" @click="openTiktokVoucherCenter">去创建</el-button>
                        <el-button
                          type="text"
                          icon="el-icon-refresh"
                          :loading="loadingVouchers"
                          @click="loadVouchers"
                        >刷新</el-button>
                      </span>
                    </div>
                    <button
                      v-for="voucher in chatVouchers"
                      :key="`${voucher.source}:${voucher.id || voucher.voucherCode}`"
                      type="button"
                      :disabled="!!sendingVoucherKey || !voucher.voucherId"
                      @click="sendVoucher(voucher)"
                    >
                      <span><b>{{ voucher.voucherCode || voucher.title || voucher.voucherId }}</b><small>{{ voucherListSubtitle(voucher) }}</small></span>
                      <i :class="sendingVoucherKey === voucher.voucherId ? 'el-icon-loading' : 'el-icon-s-promotion'" />
                    </button>
                    <span v-if="!loadingVouchers && !chatVouchers.length" class="voucher-empty">当前店铺暂无可发送的进行中优惠券</span>
                    <p>{{ activeConversation && activeConversation.platform === 'TIKTOK' ? '展示 TikTok 店铺中已创建、当前可用的优惠券；选择后发送原生卡片。' : '选择后直接发送当前平台的原生优惠券卡片。' }}</p>
                  </div>
                  <el-button slot="reference" size="small" icon="el-icon-tickets" :disabled="!canSendVoucher">优惠券</el-button>
                </el-popover>
                <el-popover
                  v-model="productPopoverVisible"
                  placement="top-start"
                  width="500"
                  trigger="click"
                  popper-class="chat-product-popover"
                  @show="openProductPicker"
                >
                  <div class="product-picker">
                    <div class="product-picker-header">
                      <div><strong>发送店铺商品</strong><span>按 SPU、商品名或规格搜索</span></div>
                      <el-button type="text" icon="el-icon-refresh" :loading="syncingProducts" @click="syncCurrentShopProducts">同步商品</el-button>
                    </div>
                    <el-input
                      v-model="productKeyword"
                      size="small"
                      clearable
                      prefix-icon="el-icon-search"
                      placeholder="例如 ATTO3、S05、脚垫"
                      @input="scheduleProductSearch"
                      @keyup.enter.native="loadChatProducts"
                    />
                    <div v-loading="loadingProducts" class="product-picker-list">
                      <div v-for="product in chatProducts" :key="product.itemId" class="product-picker-card">
                        <el-image v-if="product.imageUrl" :src="product.imageUrl" fit="cover" lazy>
                          <div slot="error" class="product-image-placeholder"><i class="el-icon-picture-outline" /></div>
                        </el-image>
                        <div v-else class="product-image-placeholder"><i class="el-icon-picture-outline" /></div>
                        <div class="product-picker-copy">
                          <strong>{{ product.itemName || product.introduction || product.skuDesc }}</strong>
                          <span>SPU：{{ product.itemSku || product.itemId }}</span>
                          <small v-if="product.variantCount">包含 {{ product.variantCount }} 个规格</small>
                          <small v-if="product.price != null">{{ product.currency || '' }} {{ product.price }}</small>
                          <small v-if="!product.sendable" class="product-unavailable">{{ product.unavailableReason }}</small>
                        </div>
                        <div class="product-picker-actions">
                          <a v-if="product.itemId" href="#" @click.prevent="openProductDetail(product)">预览</a>
                          <el-button
                            type="primary"
                            size="mini"
                            :disabled="!product.sendable || !!sendingProductKey"
                            :loading="sendingProductKey === product.itemId"
                            @click="sendProduct(product)"
                          >发送</el-button>
                        </div>
                      </div>
                      <span v-if="!loadingProducts && !chatProducts.length" class="product-picker-empty">当前店铺没有找到匹配的 SPU，可先同步商品</span>
                    </div>
                    <p>Shopee 将发送原生商品卡片；其他平台不支持原生卡片时回退为当前店铺商品链接。</p>
                  </div>
                  <el-button slot="reference" size="small" icon="el-icon-goods" :disabled="!canSendProduct">商品</el-button>
                </el-popover>
                <div class="translation-tools">
                  <el-select v-model="translationTarget" size="small" class="language-select">
                    <el-option v-for="item in translationLanguages" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                  <el-button size="small" icon="el-icon-sort" :loading="translating" :disabled="!manualReply.trim()" @click="translateReply">
                    翻译回复
                  </el-button>
                  <span>翻译后会替换回复框内容</span>
                </div>
              </div>
              <el-button type="primary" :loading="sendingManual" :disabled="!manualReply.trim()" @click="sendManualReply">发送</el-button>
            </div>
          </div>
        </template>
        <div v-else class="select-placeholder">
          <i class="el-icon-chat-line-round" />
          <strong>选择一个会话</strong>
          <span>查看消息并使用模型辅助回复</span>
        </div>
      </section>

      <aside class="assistant-panel">
        <div class="assistant-header">
          <div>
            <strong>回复建议</strong>
            <span>{{ providerName }}</span>
          </div>
          <el-tooltip content="重新生成" placement="top">
            <el-button
              icon="el-icon-refresh"
              circle
              :loading="generating"
              :disabled="!canGenerate"
              @click="generateReply"
            />
          </el-tooltip>
        </div>

        <template v-if="activeConversation">
          <div v-if="agentConfig.participationLevel === 'OBSERVER'" class="mode-notice">
            <i class="el-icon-view" />
            <div>
              <strong>陪跑模式</strong>
              <span>当前只记录客户和人工客服消息，不调用模型。</span>
            </div>
          </div>

          <div v-else-if="activeSuggestion" class="suggestion-content">
            <div class="suggestion-meta">
              <el-tag size="mini" :type="suggestionStatusType(activeSuggestion.status)">
                {{ suggestionStatusLabel(activeSuggestion.status) }}
              </el-tag>
              <el-tag v-if="activeSuggestion.riskLevel" size="mini" :type="activeSuggestion.riskLevel === 'LOW' ? 'success' : 'danger'">
                {{ activeSuggestion.riskLevel === 'LOW' ? '低风险' : '需复核' }}
              </el-tag>
              <span v-if="activeSuggestion.confidence != null">
                置信度 {{ Math.round(activeSuggestion.confidence * 100) }}%
              </span>
              <el-tag v-if="activeSuggestion.intent" size="mini" type="info">
                {{ intentLabel(activeSuggestion.intent) }}
              </el-tag>
            </div>
            <div v-if="activeSuggestion.manualConfirmationRequired" class="manual-confirmation-alert">
              <i class="el-icon-lock" />
              <div>
                <strong>必须人工确认</strong>
                <span>{{ activeSuggestion.confirmationReason || '该回复未通过自动发送保护规则' }}</span>
              </div>
            </div>
            <div class="context-badges">
              <span><i class="el-icon-chat-line-round" /> 历史对话</span>
              <span><i class="el-icon-shopping-cart-2" /> 订单与物流</span>
              <span><i class="el-icon-goods" /> 商品信息</span>
              <span v-if="activeSuggestion.knowledgeIds"><i class="el-icon-collection" /> 店铺/国家知识库</span>
            </div>
            <el-input
              v-model="suggestionDraft"
              type="textarea"
              :rows="10"
              maxlength="1000"
              show-word-limit
              resize="none"
              :disabled="activeSuggestion.status === 'SENT'"
            />
            <div class="suggestion-translation-tools">
              <el-button
                size="mini"
                icon="el-icon-sort"
                :loading="translatingSuggestion"
                :disabled="!suggestionDraft.trim()"
                @click="translateSuggestionToChinese"
              >翻译中文</el-button>
              <span>仅供客服查看，不会替换或发送中文译文</span>
            </div>
            <div v-if="showSuggestionChineseTranslation" class="suggestion-chinese-translation">
              <strong><i class="el-icon-reading" /> 中文参考</strong>
              <p>{{ suggestionChineseTranslation }}</p>
            </div>
            <p v-if="activeSuggestion.riskReason" class="risk-reason">{{ activeSuggestion.riskReason }}</p>
            <div class="usage-line">
              <span>{{ activeSuggestion.modelName }}</span>
              <span>{{ activeSuggestion.totalTokens || 0 }} tokens</span>
            </div>
            <div v-if="activeSuggestion.status !== 'SENT' && activeSuggestion.status !== 'REJECTED'" class="suggestion-actions">
              <el-button @click="rejectReply">拒绝</el-button>
              <el-button type="primary" :loading="sendingSuggestion" @click="approveAndSend">确认并发送</el-button>
            </div>

            <div v-if="!activeSuggestion.feedbackSubmitted" class="feedback-section">
              <strong>这条建议怎么样？</strong>
              <el-rate v-model="feedback.score" show-text :texts="['很差', '较差', '一般', '不错', '很好']" />
              <el-input v-model="feedback.comment" type="textarea" :rows="2" maxlength="500" placeholder="可补充修改原因" />
              <el-button size="small" :disabled="!feedback.score || savingFeedback" :loading="savingFeedback" @click="submitFeedback">
                提交反馈
              </el-button>
            </div>
          </div>

          <div v-else-if="agentConfig.participationLevel !== 'OBSERVER'" class="panel-empty assistant-empty">
            <i class="el-icon-magic-stick" />
            <span>还没有模型建议</span>
            <el-button type="primary" plain :loading="generating" :disabled="!canGenerate" @click="generateReply">
              生成回复建议
            </el-button>
          </div>
        </template>
        <div v-else class="panel-empty assistant-empty">
          <span>选择会话后显示建议</span>
        </div>
      </aside>
    </main>

    <el-dialog
      :title="`${activeConversation ? activeConversation.customerName || '客户' : '客户'}的历史订单`"
      :visible.sync="orderHistoryVisible"
      width="760px"
      append-to-body
      custom-class="order-history-dialog"
    >
      <div class="order-history" v-loading="loadingOrders">
        <article v-for="order in customerOrders" :key="order.orderSn" class="history-order-card">
          <header>
            <div>
              <strong>{{ order.orderSn }}</strong>
              <time>{{ formatOrderTime(order.payTime || order.createTime) }}</time>
            </div>
            <div class="order-summary">
              <b>{{ orderAmount(order) }}</b>
              <el-tag size="mini" :type="orderStatusType(order.orderStatus)">{{ orderStatusLabel(order.orderStatus) }}</el-tag>
              <el-button type="text" size="mini" @click="openOrderTracking(order)">物流轨迹</el-button>
            </div>
          </header>
          <div v-for="(item, index) in order.items" :key="`${order.orderSn}-${item.itemId}-${index}`" class="history-order-item">
            <a v-if="item.itemId" href="#" @click.prevent="openProductDetail(item)" class="order-item-image">
              <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.itemName" @error="hideBrokenImage">
            </a>
            <span v-else class="order-item-image">
              <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.itemName" @error="hideBrokenImage">
            </span>
            <div class="order-item-copy">
              <a v-if="item.itemId" href="#" @click.prevent="openProductDetail(item)">{{ item.itemName || '商品' }}</a>
              <strong v-else>{{ item.itemName || '商品' }}</strong>
              <span v-if="item.modelName">规格：{{ item.modelName }}</span>
              <span v-if="item.itemSku">SKU：{{ item.itemSku }}</span>
              <span v-if="item.modelSku">中文货号：{{ item.modelSku }}</span>
            </div>
            <div class="order-item-price">
              <span>{{ order.currency }} {{ item.price == null ? '-' : item.price }}</span>
              <small>× {{ item.quantity || 1 }}</small>
            </div>
          </div>
          <footer v-if="order.paymentMethod || order.shippingCarrier">
            <span v-if="order.paymentMethod">支付：{{ order.paymentMethod }}</span>
            <span v-if="order.shippingCarrier">物流：{{ order.shippingCarrier }}</span>
          </footer>
          <div v-if="order.refunds && order.refunds.length" class="history-refunds">
            <strong>退款记录</strong>
            <div v-for="refund in order.refunds" :key="refund.refundSn">
              <span>{{ refund.refundSn }}</span>
              <el-tag size="mini" :type="refund.taskStatus === 2 ? 'success' : 'warning'">{{ refund.platformStatus || '处理中' }}</el-tag>
              <span v-if="refund.amount">{{ order.currency }} {{ refund.amount }}</span>
              <small v-if="refund.reason">{{ refund.reason }}</small>
            </div>
          </div>
        </article>
        <div v-if="!customerOrders.length && !loadingOrders" class="panel-empty compact order-empty">
          <i class="el-icon-shopping-bag-2" />
          <span>该客户在当前店铺暂无历史订单</span>
        </div>
      </div>
    </el-dialog>

    <el-dialog title="物流轨迹" :visible.sync="trackingVisible" width="620px" append-to-body>
      <div v-loading="trackingLoading" style="min-height:120px">
        <div v-if="trackingDetail" class="tracking-detail">
          <p><b>{{ trackingDetail.carrier || '物流' }}</b><span>{{ trackingDetail.trackingNumber || '暂无运单号' }}</span></p>
          <el-timeline v-if="trackingDetail.events && trackingDetail.events.length">
            <el-timeline-item v-for="(event,index) in trackingDetail.events" :key="index" :timestamp="formatOrderTime(event.time)" placement="top">
              <b>{{ event.description || event.status }}</b><small v-if="event.status">{{ event.status }}</small>
            </el-timeline-item>
          </el-timeline>
          <div v-else class="profile-empty">暂无物流轨迹</div>
        </div>
      </div>
    </el-dialog>

    <el-dialog
      :title="`${activeConversation ? activeConversation.customerName || '客户' : '客户'} · 客户画像`"
      :visible.sync="customerProfileVisible"
      width="860px"
      append-to-body
      custom-class="customer-profile-dialog"
    >
      <div class="customer-profile" v-loading="loadingCustomerProfile">
        <div class="profile-risk-header">
          <div>
            <span>综合风险</span>
            <strong :class="`risk-${String(customerProfile.riskLevel || 'LOW').toLowerCase()}`">
              {{ riskLevelLabel(customerProfile.riskLevel) }}
            </strong>
          </div>
          <div class="risk-tags">
            <el-tag
              v-for="tag in customerProfile.riskTags"
              :key="tag"
              size="small"
              :type="riskTagType(customerProfile.riskLevel)"
            >{{ tag }}</el-tag>
          </div>
        </div>

        <div v-if="customerProfile.customerTags.length" class="profile-auto-tags">
          <span>自动标签</span>
          <div>
            <b v-for="tag in customerProfile.customerTags" :key="tag" :class="customerTagClass(tag)">{{ tag }}</b>
          </div>
        </div>

        <div class="profile-metrics">
          <div><span>历史订单</span><strong>{{ customerProfile.totalOrders }}</strong></div>
          <div><span>退款</span><strong>{{ customerProfile.refundCount }}</strong><small>{{ percent(customerProfile.refundRate) }}</small></div>
          <div><span>取消</span><strong>{{ customerProfile.cancelCount }}</strong><small>{{ percent(customerProfile.cancelRate) }}</small></div>
          <div><span>投诉记录</span><strong>{{ customerProfile.complaintCount }}</strong></div>
          <div><span>近24小时购买</span><strong>{{ customerProfile.ordersLast24Hours }}</strong></div>
          <div><span>近7天购买</span><strong>{{ customerProfile.ordersLast7Days }}</strong></div>
        </div>

        <section class="profile-section">
          <h4>风险预警</h4>
          <div v-if="customerProfile.alerts.length" class="profile-alerts">
            <div v-for="alert in customerProfile.alerts" :key="`${alert.type}-${alert.detail}`" :class="['profile-alert', alert.severity.toLowerCase()]">
              <i :class="alert.severity === 'HIGH' ? 'el-icon-warning' : 'el-icon-warning-outline'" />
              <div><strong>{{ alert.title }}</strong><span>{{ alert.detail }}</span></div>
            </div>
          </div>
          <div v-else class="profile-empty">未发现重复退款、异常地址或异常购买频率</div>
        </section>

        <section class="profile-section">
          <div class="section-heading-row">
            <h4>客服备注</h4>
            <span>永久备注跨店铺显示；店铺备注仅当前店铺显示</span>
          </div>
          <div class="note-compose">
            <el-select v-model="customerNote.scope" size="small">
              <el-option label="当前店铺备注" value="SHOP" />
              <el-option label="永久备注" value="PERMANENT" />
            </el-select>
            <el-input v-model="customerNote.content" type="textarea" :rows="2" maxlength="2000" placeholder="输入客服内部备注，不会发送给客户" />
            <el-button type="primary" :loading="savingCustomerNote" @click="saveCustomerNote">添加备注</el-button>
          </div>
          <div v-if="customerProfile.notes.length" class="customer-note-list">
            <div v-for="note in customerProfile.notes" :key="note.id" class="customer-note-item">
              <el-tag size="mini" :type="note.scope === 'PERMANENT' ? 'danger' : 'info'">
                {{ note.scope === 'PERMANENT' ? '永久' : '本店' }}
              </el-tag>
              <div><span>{{ note.content }}</span><small>{{ note.createUserName }} · {{ formatTime(note.createdTime) }}</small></div>
              <el-button type="text" class="danger-text" @click="removeCustomerNote(note)">删除</el-button>
            </div>
          </div>
          <div v-else class="profile-empty">暂无客服备注</div>
        </section>

        <section class="profile-section">
          <div class="section-heading-row">
            <h4>最近订单</h4>
            <el-button type="text" @click="openOrderHistory">查看全部订单详情</el-button>
          </div>
          <div v-if="customerProfile.recentOrders.length" class="profile-order-list">
            <div v-for="order in customerProfile.recentOrders.slice(0, 5)" :key="order.orderSn" class="profile-order-item">
              <div><strong>{{ order.orderSn }}</strong><span>{{ formatOrderTime(order.payTime || order.createTime) }}</span></div>
              <span>{{ order.shippingCarrier || '暂无物流商' }}</span>
              <el-tag size="mini" :type="orderStatusType(order.orderStatus)">{{ orderStatusLabel(order.orderStatus) }}</el-tag>
            </div>
          </div>
          <div v-else class="profile-empty">暂无历史订单</div>
        </section>
      </div>
    </el-dialog>

    <el-dialog
      title="商品详情"
      :visible.sync="productDetailVisible"
      width="800px"
      append-to-body
    >
      <div v-loading="productDetailLoading" style="min-height:180px">
        <el-alert v-if="productDetailError" :title="productDetailError" type="error" :closable="false" />
        <template v-if="productDetail">
          <h3>{{ productDetail.name }}</h3>
          <el-tag v-if="productDetail.status" size="small">{{ productDetail.status }}</el-tag>
          <div style="display:flex;gap:10px;overflow-x:auto;margin:16px 0">
            <el-image v-for="(url,i) in productDetail.images || []" :key="i" :src="url" :preview-src-list="productDetail.images" fit="contain" style="width:150px;height:150px;flex-shrink:0" />
          </div>
          <el-table :data="productDetail.variants || []" border max-height="320">
            <el-table-column prop="name" label="规格" min-width="160" />
            <el-table-column prop="sku" label="SKU" min-width="160" />
            <el-table-column label="价格" width="130"><template slot-scope="s">{{ s.row.currency }} {{ s.row.price == null ? '未知' : s.row.price }}</template></el-table-column>
            <el-table-column label="可售库存" width="100"><template slot-scope="s">{{ s.row.stock == null ? '未知' : s.row.stock }}</template></el-table-column>
          </el-table>
        </template>
      </div>
    </el-dialog>

    <el-dialog
      title="智能客服配置"
      :visible.sync="configVisible"
      width="960px"
      custom-class="agent-config-dialog"
      :close-on-click-modal="false"
    >
      <el-tabs v-model="configTab" @tab-click="handleConfigTabClick">
        <el-tab-pane label="参与级别" name="agent">
          <el-form label-position="top" class="config-form">
            <el-form-item label="配置范围">
              <el-select v-model="configAccountKey" @change="loadAgentConfig">
                <el-option :label="`${activePlatformName} 平台默认`" value="0" />
                <el-option v-for="account in accounts" :key="account.accountId" :label="account.displayName" :value="account.accountId" />
              </el-select>
            </el-form-item>
            <el-form-item label="参与级别">
              <el-radio-group v-model="configForm.participationLevel">
                <el-radio-button label="OBSERVER">陪跑</el-radio-button>
                <el-radio-button label="COPILOT">半参与</el-radio-button>
                <el-radio-button label="AUTOPILOT">全参与</el-radio-button>
              </el-radio-group>
              <p class="field-help">{{ modeDescription(configForm.participationLevel) }}</p>
            </el-form-item>
            <el-form-item v-if="configForm.participationLevel !== 'OBSERVER'" label="回复模型">
              <el-select v-model="configForm.providerConfigId" placeholder="请选择模型配置">
                <el-option
                  v-for="provider in enabledProviders"
                  :key="provider.id"
                  :label="`${provider.configName} · ${provider.modelName}`"
                  :value="provider.id"
                />
              </el-select>
            </el-form-item>
            <div class="config-grid">
              <el-form-item label="携带最近消息数">
                <el-input-number v-model="configForm.recentMessageLimit" :min="4" :max="30" />
              </el-form-item>
              <el-form-item label="自动发送最低置信度">
                <el-input-number v-model="configForm.minConfidence" :min="0" :max="1" :step="0.05" :precision="2" />
              </el-form-item>
            </div>
            <el-form-item label="自动发送保护">
              <el-switch v-model="configForm.autoReplyLowRiskOnly" active-text="仅自动发送低风险回复" />
            </el-form-item>
            <el-form-item label="系统提示词">
              <el-input v-model="configForm.systemPrompt" type="textarea" :rows="5" maxlength="3000" show-word-limit />
            </el-form-item>
          </el-form>
        </el-tab-pane>

        <el-tab-pane label="模型提供商" name="providers">
          <div class="provider-toolbar">
            <span>密钥只填写环境变量名，不在数据库保存明文。</span>
            <el-button type="primary" icon="el-icon-plus" size="small" @click="openProviderForm()">新增配置</el-button>
          </div>
          <el-table :data="providers" border size="small">
            <el-table-column prop="configName" label="配置" min-width="130" />
            <el-table-column prop="apiProtocol" label="协议" width="135" />
            <el-table-column prop="modelName" label="模型" min-width="130" />
            <el-table-column label="状态" width="90">
              <template slot-scope="scope">
                <el-tag size="mini" :type="scope.row.enabled ? 'success' : 'info'">
                  {{ scope.row.enabled ? '启用' : '停用' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="80">
              <template slot-scope="scope">
                <el-button icon="el-icon-edit" circle size="mini" @click="openProviderForm(scope.row)" />
              </template>
            </el-table-column>
          </el-table>
          <div v-if="!providers.length" class="model-empty">
            <i class="el-icon-cpu" />
            <strong>还没有模型 API 配置</strong>
            <span>可快速创建 OpenAI Responses 配置，密钥仍从服务器环境变量读取。</span>
            <el-button type="primary" plain size="small" @click="openOpenAiPreset">添加 OpenAI 配置</el-button>
          </div>
        </el-tab-pane>

        <el-tab-pane label="知识库" name="knowledge">
          <div class="knowledge-toolbar">
            <el-select v-model="knowledgeAccountKey" size="small" @change="loadKnowledge">
              <el-option :label="`${activePlatformName} 平台默认`" value="0" />
              <el-option v-for="account in accounts" :key="account.accountId" :label="account.displayName" :value="account.accountId" />
            </el-select>
            <el-input v-model.trim="knowledgeCountry" size="small" clearable placeholder="国家，如 PH；* 为全部" @keyup.enter.native="loadKnowledge" />
            <el-button size="small" icon="el-icon-search" @click="loadKnowledge">查询</el-button>
            <el-button type="primary" size="small" icon="el-icon-plus" @click="openKnowledgeForm()">新增知识</el-button>
          </div>
          <el-table :data="knowledgeList" border size="small" max-height="360">
            <el-table-column prop="title" label="问题/主题" min-width="150" />
            <el-table-column prop="country" label="国家" width="70" />
            <el-table-column prop="keywords" label="匹配关键词" min-width="150" show-overflow-tooltip />
            <el-table-column prop="answer" label="标准答案" min-width="220" show-overflow-tooltip />
            <el-table-column label="状态" width="70">
              <template slot-scope="scope"><el-tag size="mini" :type="scope.row.enabled ? 'success' : 'info'">{{ scope.row.enabled ? '启用' : '停用' }}</el-tag></template>
            </el-table-column>
            <el-table-column label="操作" width="100">
              <template slot-scope="scope">
                <el-button type="text" @click="openKnowledgeForm(scope.row)">编辑</el-button>
                <el-button type="text" class="danger-text" @click="removeKnowledge(scope.row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="人工回复学习" name="human-memory">
          <el-alert
            class="human-memory-alert"
            type="info"
            :closable="false"
            show-icon
            title="客服手动发送的回复会自动提取为候选；审核入库后，AI 才会在同店铺、同国家的回复中引用。"
          />
          <div class="human-memory-toolbar">
            <el-select v-model="humanReplyMemoryFilters.accountKey" size="small" clearable placeholder="全部店铺" @change="reloadHumanReplyMemories">
              <el-option v-for="account in accounts" :key="account.accountId" :label="account.displayName" :value="account.accountId" />
            </el-select>
            <el-input v-model.trim="humanReplyMemoryFilters.country" size="small" clearable placeholder="国家，如 PH" @keyup.enter.native="reloadHumanReplyMemories" />
            <el-select v-model="humanReplyMemoryFilters.status" size="small" @change="reloadHumanReplyMemories">
              <el-option label="待审核" value="PENDING" />
              <el-option label="已入库" value="APPROVED" />
              <el-option label="已忽略" value="REJECTED" />
            </el-select>
            <el-button size="small" icon="el-icon-search" @click="reloadHumanReplyMemories">查询</el-button>
            <el-button
              type="primary"
              size="small"
              icon="el-icon-magic-stick"
              :loading="extractingHumanReplyMemories"
              @click="extractHistoricalHumanReplies"
            >提取近30天</el-button>
          </div>
          <el-table v-loading="loadingHumanReplyMemories" :data="humanReplyMemories" border size="small" max-height="380">
            <el-table-column label="客户问题" min-width="190">
              <template slot-scope="scope"><div class="memory-copy">{{ scope.row.question }}</div></template>
            </el-table-column>
            <el-table-column label="人工回复" min-width="230">
              <template slot-scope="scope"><div class="memory-copy">{{ scope.row.answer }}</div></template>
            </el-table-column>
            <el-table-column prop="country" label="国家" width="65" />
            <el-table-column label="累计" width="60">
              <template slot-scope="scope">{{ scope.row.occurrenceCount || 1 }} 次</template>
            </el-table-column>
            <el-table-column label="风险" width="70">
              <template slot-scope="scope">
                <el-tag v-if="scope.row.containsSensitiveData" size="mini" type="warning">已脱敏</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="提取信息" width="125">
              <template slot-scope="scope">
                <div class="memory-meta"><span>{{ scope.row.operatorCode || '系统' }}</span><small>{{ formatTime(scope.row.updatedTime) }}</small></div>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120" fixed="right">
              <template slot-scope="scope">
                <template v-if="scope.row.status === 'PENDING'">
                  <el-button type="text" @click="openHumanReplyReview(scope.row)">审核入库</el-button>
                  <el-button type="text" class="danger-text" @click="rejectHumanReply(scope.row)">忽略</el-button>
                </template>
                <el-tag v-else-if="scope.row.status === 'APPROVED'" size="mini" type="success">已入库</el-tag>
                <el-tag v-else size="mini" type="info">已忽略</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <div class="human-memory-pagination">
            <span>共 {{ humanReplyMemoryTotal }} 条</span>
            <el-pagination
              small
              layout="prev, pager, next"
              :current-page="humanReplyMemoryFilters.pageNum"
              :page-size="humanReplyMemoryFilters.pageSize"
              :total="humanReplyMemoryTotal"
              @current-change="changeHumanReplyMemoryPage"
            />
          </div>
        </el-tab-pane>
      </el-tabs>
      <div slot="footer">
        <el-button @click="configVisible = false">关闭</el-button>
        <el-button v-if="configTab === 'agent'" type="primary" :loading="savingConfig" @click="saveConfig">保存配置</el-button>
      </div>
    </el-dialog>

    <el-dialog title="客户补发标记" :visible.sync="reshipMarkDialogVisible" width="500px" append-to-body :close-on-click-modal="false">
      <el-alert title="标记后，该客户的新订单会暂停自动发货，等待人工确认。" type="warning" :closable="false" show-icon />
      <el-form label-position="top" style="margin-top:16px">
        <el-form-item label="补发原因（必填）">
          <el-input v-model.trim="reshipReason" type="textarea" :rows="4" maxlength="500" show-word-limit placeholder="例如：雨眉损坏，需要确认补发" />
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button v-if="reshipMark" type="danger" plain :loading="savingReshipMark" @click="removeReshipMark">取消补发标记</el-button>
        <el-button @click="reshipMarkDialogVisible = false">关闭</el-button>
        <el-button type="primary" :loading="savingReshipMark" :disabled="!reshipReason" @click="saveReshipMark">{{ reshipMark ? '修改原因' : '保存标记' }}</el-button>
      </div>
    </el-dialog>

    <el-dialog
      :title="providerForm.id ? '编辑模型配置' : '新增模型配置'"
      :visible.sync="providerVisible"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form label-position="top" class="provider-form">
        <div class="config-grid">
          <el-form-item label="配置名称">
            <el-input v-model.trim="providerForm.configName" placeholder="例如：OpenAI 客服" />
          </el-form-item>
          <el-form-item label="接口协议">
            <el-select v-model="providerForm.apiProtocol" @change="changeProviderProtocol">
              <el-option v-for="item in modelProtocols" :key="item.protocol" :label="item.displayName" :value="item.protocol" />
            </el-select>
          </el-form-item>
        </div>
        <el-alert
          v-if="isDeepSeekProProvider(providerForm)"
          class="provider-compatibility-alert"
          type="warning"
          :closable="false"
          show-icon
          title="DeepSeek Pro 请使用 Chat Completions；保存时会自动关闭思考模式并启用 JSON 输出。"
        />
        <el-form-item label="Base URL">
          <el-input v-model.trim="providerForm.baseUrl" placeholder="https://api.openai.com" />
        </el-form-item>
        <div class="config-grid">
          <el-form-item label="接口路径">
            <el-input v-model.trim="providerForm.apiPath" />
          </el-form-item>
          <el-form-item label="模型名称">
            <el-input v-model.trim="providerForm.modelName" placeholder="由模型提供商给出的模型ID" />
          </el-form-item>
        </div>
        <el-form-item label="API Key（保存到数据库）">
          <el-input
            v-model.trim="providerForm.apiKey"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="providerForm.apiKeyConfigured ? '已配置；留空则保持原密钥不变' : '粘贴模型平台 API Key'"
          />
          <p class="field-help">接口不会回传已保存的密钥。也可以不填此项，改用下面的服务器环境变量。</p>
        </el-form-item>
        <el-form-item label="API Key 环境变量名（可选）">
          <el-input v-model.trim="providerForm.apiKeyEnv" placeholder="例如 OPENAI_API_KEY；这里不要填写真实 Key" />
        </el-form-item>
        <div class="config-grid">
          <el-form-item label="鉴权请求头">
            <el-input v-model.trim="providerForm.apiKeyHeader" placeholder="Authorization" />
          </el-form-item>
          <el-form-item label="Key 前缀">
            <el-input v-model="providerForm.apiKeyPrefix" placeholder="Bearer " />
          </el-form-item>
        </div>
        <el-form-item label="额外请求头（JSON）">
          <el-input v-model="providerForm.extraHeadersJson" type="textarea" :rows="2" placeholder='{"OpenAI-Organization":"${OPENAI_ORG_ID}"}' />
        </el-form-item>
        <el-form-item label="额外请求参数（JSON）">
          <el-input v-model="providerForm.extraBodyJson" type="textarea" :rows="2" placeholder='{"reasoning":{"effort":"low"}}' />
        </el-form-item>
        <div class="config-grid three">
          <el-form-item label="输出上限">
            <el-input-number v-model="providerForm.maxOutputTokens" :min="50" :max="2000" />
          </el-form-item>
          <el-form-item label="温度">
            <el-input-number v-model="providerForm.temperature" :min="0" :max="2" :step="0.1" :precision="1" />
          </el-form-item>
          <el-form-item label="超时(ms)">
            <el-input-number v-model="providerForm.timeoutMs" :min="3000" :max="300000" :step="1000" />
          </el-form-item>
        </div>
        <el-checkbox v-model="providerForm.enabled">启用</el-checkbox>
        <el-checkbox v-model="providerForm.defaultFlag">设为默认</el-checkbox>
      </el-form>
      <div slot="footer">
        <el-button @click="providerVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingProvider" @click="saveProvider">保存</el-button>
      </div>
    </el-dialog>

    <el-dialog title="知识库条目" :visible.sync="knowledgeVisible" width="600px" :close-on-click-modal="false">
      <el-form label-position="top">
        <div class="config-grid">
          <el-form-item label="店铺范围">
            <el-select v-model="knowledgeForm.accountKey">
              <el-option :label="`${activePlatformName} 平台默认`" value="0" />
              <el-option v-for="account in accounts" :key="account.accountId" :label="account.displayName" :value="account.accountId" />
            </el-select>
          </el-form-item>
          <el-form-item label="国家"><el-input v-model.trim="knowledgeForm.country" placeholder="PH；* 表示全部国家" /></el-form-item>
        </div>
        <el-form-item label="问题/主题"><el-input v-model.trim="knowledgeForm.title" maxlength="200" /></el-form-item>
        <el-form-item label="匹配关键词"><el-input v-model="knowledgeForm.keywords" maxlength="1000" placeholder="多个关键词用逗号分隔，如：多久发货, when ship" /></el-form-item>
        <el-form-item label="标准答案"><el-input v-model="knowledgeForm.answer" type="textarea" :rows="6" /></el-form-item>
        <div class="config-grid">
          <el-form-item label="优先级"><el-input-number v-model="knowledgeForm.priority" :min="0" :max="100" /></el-form-item>
          <el-form-item label="状态"><el-switch v-model="knowledgeForm.enabled" active-text="启用" /></el-form-item>
        </div>
      </el-form>
      <div slot="footer">
        <el-button @click="knowledgeVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingKnowledge" @click="saveKnowledge">保存</el-button>
      </div>
    </el-dialog>

    <el-dialog
      title="审核人工回复学习候选"
      :visible.sync="humanReplyReviewVisible"
      width="660px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        v-if="humanReplyReviewForm.containsSensitiveData"
        class="human-memory-review-alert"
        type="warning"
        :closable="false"
        show-icon
        title="已自动将链接、联系方式、金额或长编号替换为占位符，请确认后再入库。"
      />
      <el-form label-position="top">
        <div class="config-grid">
          <el-form-item label="知识范围">
            <el-input :value="accountDisplayName(humanReplyReviewForm.accountKey)" disabled />
          </el-form-item>
          <el-form-item label="国家">
            <el-input v-model.trim="humanReplyReviewForm.country" placeholder="PH；* 表示全部国家" />
          </el-form-item>
        </div>
        <el-form-item label="客户问题/知识标题">
          <el-input v-model.trim="humanReplyReviewForm.title" maxlength="200" />
        </el-form-item>
        <el-form-item label="匹配关键词">
          <el-input v-model="humanReplyReviewForm.keywords" maxlength="1000" placeholder="多个关键词用逗号分隔" />
        </el-form-item>
        <el-form-item label="标准答案">
          <el-input v-model="humanReplyReviewForm.answer" type="textarea" :rows="6" maxlength="4000" show-word-limit />
        </el-form-item>
        <el-form-item label="优先级">
          <el-input-number v-model="humanReplyReviewForm.priority" :min="0" :max="100" />
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button @click="humanReplyReviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingHumanReplyReview" @click="approveHumanReply">确认入库</el-button>
      </div>
    </el-dialog>

    <el-dialog title="AI 回复效果" :visible.sync="statsVisible" width="900px">
      <div class="stats-toolbar">
        <el-select v-model="statsDays" size="small" @change="loadStats">
          <el-option label="最近7天" :value="7" /><el-option label="最近30天" :value="30" /><el-option label="最近90天" :value="90" />
        </el-select>
        <span>{{ filters.accountKey ? '当前店铺' : '当前平台全部店铺' }}</span>
      </div>
      <el-alert
        class="quality-alert"
        :type="qualityAlertType(replyStats.qualityStatus)"
        :title="qualityStatusLabel(replyStats.qualityStatus)"
        :description="replyStats.qualityMessage || '暂无评估结论'"
        :closable="false"
        show-icon
      />
      <div class="reply-stats" v-loading="loadingStats">
        <div><span>生成建议</span><strong>{{ replyStats.generatedCount }}</strong></div>
        <div><span>采纳率</span><strong>{{ percent(replyStats.adoptionRate) }}</strong></div>
        <div><span>修改率</span><strong>{{ percent(replyStats.modificationRate) }}</strong></div>
        <div><span>失败率</span><strong>{{ percent(replyStats.failureRate) }}</strong></div>
        <div><span>人工评分</span><strong>{{ Number(replyStats.averageScore || 0).toFixed(2) }}</strong><small>{{ replyStats.feedbackCount }} 条</small></div>
        <div><span>评分覆盖率</span><strong>{{ percent(replyStats.feedbackCoverageRate) }}</strong></div>
        <div><span>好评率（4-5分）</span><strong>{{ percent(replyStats.positiveFeedbackRate) }}</strong></div>
        <div><span>平均响应时间</span><strong>{{ duration(replyStats.averageResponseSeconds) }}</strong></div>
        <div><span>待人工复核</span><strong>{{ replyStats.reviewRequiredCount }}</strong></div>
        <div><span>已发送</span><strong>{{ replyStats.sentCount }}</strong></div>
        <div><span>Token 用量</span><strong>{{ Number(replyStats.totalTokens || 0).toLocaleString() }}</strong></div>
        <div><span>人工知识待审核</span><strong>{{ replyStats.pendingMemoryCount }}</strong><small>已入库 {{ replyStats.approvedMemoryCount }}</small></div>
      </div>
    </el-dialog>

    <el-dialog title="创建客服补发优惠券" :visible.sync="voucherDialogVisible" width="520px" :close-on-click-modal="false">
      <div v-loading="loadingVoucherContext" class="voucher-context-card">
        <div><span>客户所属国家</span><strong>{{ voucherContext.country || '-' }}</strong></div>
        <div><span>创建店铺</span><strong>{{ voucherContext.shopName || '-' }}</strong></div>
        <div><span>固定规则</span><strong>非公开 · 限用1次 · 10分钟后生效 · 有效7天</strong></div>
      </div>
      <el-alert title="优惠券将直接创建到当前客户所属国家的 Shopee 店铺；国家和店铺不可手动修改。" type="warning" :closable="false" show-icon />
      <el-form label-position="top" class="voucher-form" @submit.native.prevent="saveVoucher">
        <el-form-item :label="`优惠金额${voucherContext.currency ? `（${voucherContext.currency}）` : ''}`" required>
          <el-input-number v-model="voucherForm.discountAmount" :min="0" :max="100000000" :precision="2" :step="1" controls-position="right" />
        </el-form-item>
        <el-form-item
          :label="`最低消费金额${voucherContext.currency ? `（${voucherContext.currency}）` : ''}`"
          :error="voucherMinimumError"
        >
          <el-input-number v-model="voucherForm.minBasketPrice" :min="0" :max="100000000" :precision="2" :step="1" controls-position="right" />
          <div v-if="!voucherMinimumError" class="voucher-form-tip">填 0 表示无最低消费；非 0 时必须高于优惠金额。</div>
        </el-form-item>
        <el-form-item label="券码后缀（选填）">
          <el-input v-model.trim="voucherForm.voucherCode" maxlength="5" show-word-limit placeholder="留空由系统生成5位字母数字" />
        </el-form-item>
        <el-form-item label="优惠券名称">
          <el-input v-model.trim="voucherForm.title" maxlength="100" placeholder="客服售后补发券" />
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button native-type="button" @click="voucherDialogVisible = false">取消</el-button>
        <el-button native-type="button" type="primary" :loading="savingVoucher" :disabled="!voucherCanSubmit" @click.prevent="saveVoucher">确认创建并发送</el-button>
      </div>
    </el-dialog>

    <el-dialog v-if="canUseVideo" title="客服视频库" :visible.sync="videoLibraryVisible" width="760px" append-to-body>
      <div class="video-library-toolbar">
        <el-input v-model.trim="videoLibraryKeyword" clearable prefix-icon="el-icon-search" placeholder="搜索视频名称" @keyup.enter.native="loadVideoLibrary" />
        <el-button icon="el-icon-search" @click="loadVideoLibrary">搜索</el-button>
        <input ref="videoLibraryInput" class="chat-media-input" type="file" accept="video/mp4,.mp4" @change="handleVideoLibraryUpload">
        <el-button type="primary" icon="el-icon-upload" :loading="videoLibraryUploading" :disabled="videoLibraryUploading" @click="$refs.videoLibraryInput.click()">上传视频</el-button>
      </div>
      <div v-if="videoLibraryUploading" class="video-library-progress">
        <span>正在上传视频</span>
        <b>{{ videoLibraryUploadPercent }}%</b>
        <el-progress :percentage="videoLibraryUploadPercent" :stroke-width="10" :show-text="false" />
      </div>
      <el-alert
        :title="canSendVideo ? 'TikTok 和 Shopee 将直接发送原生视频' : '当前平台暂不支持发送视频；视频库仍可上传和管理。'"
        :type="canSendVideo ? 'info' : 'warning'"
        :closable="false"
        show-icon
      />
      <div v-loading="videoLibraryLoading" class="video-library-list">
        <article v-for="video in videoLibrary" :key="video.id" class="video-library-card">
          <video :src="video.publicUrl" controls playsinline preload="metadata" />
          <div>
            <strong>{{ video.name }}</strong>
            <span>{{ formatFileSize(video.fileSize) }} · {{ video.updatedTime || '' }}</span>
            <small v-if="video.createdBy">上传人：{{ video.createdBy }}</small>
          </div>
          <div class="video-library-actions">
            <el-button size="mini" @click="renameVideoLibraryItem(video)">重命名</el-button>
            <el-button size="mini" type="danger" plain @click="removeVideoLibraryItem(video)">删除</el-button>
            <el-button size="mini" type="primary" :loading="sendingVideoAssetId === video.id" :disabled="!canSendVideo || !!sendingVideoAssetId" @click="sendVideoLibraryItem(video)">{{ canSendVideo ? '发送' : '平台不支持' }}</el-button>
          </div>
        </article>
        <div v-if="!videoLibraryLoading && !videoLibrary.length" class="product-picker-empty">视频库中还没有视频</div>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import dayjs from 'dayjs'
import {
  addChatCustomerNote,
  addSuggestionFeedback,
  approveHumanReplyMemory,
  approveSuggestion,
  createChatKnowledge,
  createModelProvider,
  deleteChatKnowledge,
  deleteChatCustomerNote,
  extractHumanReplyMemories,
  generateSuggestion,
  getAgentConfig,
  getChatConversations,
  getChatCustomerOrders,
  getChatOrderTracking,
  getChatCustomerProfile,
  getChatReshipMark,
  getChatVoucherContext,
  getChatVouchers,
  getChatStickers,
  getChatMessages,
  getChatProducts,
  getChatVideoLibrary,
  getChatProductDetail,
  getChatKnowledge,
  getChatPlatformAccounts,
  getChatPlatforms,
  getChatReplyStats,
  getHumanReplyMemories,
  getModelProtocols,
  getModelProviders,
  getSuggestions,
  rejectSuggestion,
  rejectHumanReplyMemory,
  markChatConversation,
  openChatContact,
  removeChatReshipMark,
  saveAgentConfig,
  saveChatVoucher,
  saveChatReshipMark,
  sendChatVoucher,
  sendChatImage,
  sendChatVideo,
  sendChatVideoAsset,
  sendChatMessage,
  sendChatProduct,
  sendChatSticker,
  searchChatContacts,
  syncChatProducts,
  syncChat,
  translateChatReply,
  unmarkChatConversation,
  updateChatKnowledge,
  updateModelProvider,
  uploadChatVideoAsset,
  renameChatVideoAsset,
  deleteChatVideoAsset
} from '@/api/chat'

const defaultAgentConfig = () => ({
  participationLevel: 'OBSERVER',
  providerConfigId: null,
  systemPrompt: '',
  promptVersion: 'v1',
  recentMessageLimit: 12,
  minConfidence: 0.75,
  autoReplyLowRiskOnly: true,
  enabled: true
})

const defaultProvider = () => ({
  id: null,
  configName: '',
  providerType: 'openai_compatible',
  apiProtocol: 'responses',
  baseUrl: 'https://api.openai.com',
  apiPath: '/v1/responses',
  modelName: '',
  apiKey: '',
  apiKeyConfigured: false,
  apiKeyEnv: '',
  apiKeyHeader: 'Authorization',
  apiKeyPrefix: 'Bearer ',
  extraHeadersJson: '',
  extraBodyJson: '',
  timeoutMs: 120000,
  maxOutputTokens: 500,
  temperature: 0.3,
  enabled: true,
  defaultFlag: false
})

const defaultKnowledge = () => ({
  id: null,
  platform: 'SHOPEE',
  accountKey: '0',
  country: '*',
  title: '',
  keywords: '',
  answer: '',
  priority: 0,
  enabled: true
})

const defaultHumanReplyReview = () => ({
  id: null,
  title: '',
  keywords: '',
  answer: '',
  country: '*',
  priority: 5,
  containsSensitiveData: false
})

const defaultCustomerProfile = () => ({
  riskLevel: 'LOW',
  customerTags: [],
  riskTags: [],
  alerts: [],
  notes: [],
  recentOrders: [],
  totalOrders: 0,
  refundCount: 0,
  cancelCount: 0,
  complaintCount: 0,
  ordersLast24Hours: 0,
  ordersLast7Days: 0,
  refundRate: 0,
  cancelRate: 0
})

export default {
  name: 'ChatAssistant',
  data() {
    return {
      conversations: [],
      contactCandidates: [],
      messages: [],
      customerOrders: [],
      suggestions: [],
      platforms: [],
      accounts: [],
      providers: [],
      knowledgeList: [],
      humanReplyMemories: [],
      modelProtocols: [],
      activeConversation: null,
      productDetailVisible: false,
      productDetailLoading: false,
      productDetail: null,
      productDetailError: '',
      productDetailRequest: 0,
      activeSuggestion: null,
      agentConfig: defaultAgentConfig(),
      customerProfile: defaultCustomerProfile(),
      filters: { keyword: '', platform: 'ALL', accountKey: '', unreadOnly: false, involvedByMe: false, markedOnly: false },
      total: 0,
      pageNum: 1,
      pageSize: 20,
      loadingConversations: false,
      loadingContacts: false,
      contactSearchError: '',
      conversationSearchError: '',
      openingContactKey: '',
      loadingMessages: false,
      switchingConversation: false,
      markingConversation: false,
      reshipMark: null,
      reshipMarkDialogVisible: false,
      reshipReason: '',
      savingReshipMark: false,
      loadingOrders: false,
      trackingVisible: false,
      trackingLoading: false,
      trackingDetail: null,
      loadingCustomerProfile: false,
      syncing: false,
      generating: false,
      sendingManual: false,
      sendingImage: false,
      sendingVideo: false,
      videoLibraryVisible: false,
      videoLibraryLoading: false,
      videoLibraryUploading: false,
      videoLibraryUploadPercent: 0,
      videoLibraryKeyword: '',
      videoLibrary: [],
      sendingVideoAssetId: null,
      sendingSuggestion: false,
      translating: false,
      translatingSuggestion: false,
      loadingStickers: false,
      sendingStickerKey: '',
      loadingVouchers: false,
      loadingProducts: false,
      syncingProducts: false,
      savingVoucher: false,
      savingFeedback: false,
      savingConfig: false,
      savingProvider: false,
      savingKnowledge: false,
      loadingHumanReplyMemories: false,
      extractingHumanReplyMemories: false,
      savingHumanReplyReview: false,
      loadingStats: false,
      manualReply: '',
      pendingImage: null,
      pendingVideo: null,
      quotedMessage: null,
      highlightedMessageId: '',
      quoteHighlightTimer: null,
      translationTarget: 'English',
      translationLanguages: [
        { label: '英语', value: 'English' },
        { label: '简体中文', value: 'Simplified Chinese' },
        { label: '西班牙语', value: 'Spanish' },
        { label: '葡萄牙语', value: 'Portuguese' },
        { label: '泰语', value: 'Thai' },
        { label: '印尼语', value: 'Indonesian' },
        { label: '马来语', value: 'Malay' },
        { label: '越南语', value: 'Vietnamese' },
        { label: '菲律宾语', value: 'Filipino' }
      ],
      emojis: [
        '😊', '😂', '🥰', '😍', '🥳', '😎', '🤔', '😅',
        '😉', '😋', '🤗', '🤩', '😢', '😭', '😔', '🙏',
        '👍', '👌', '👏', '💪', '🤝', '👋', '🤞', '💖',
        '❤️', '🧡', '💛', '💚', '💙', '💜', '🎉', '🎁',
        '✨', '🌟', '🔥', '💯', '✅', '⚠️', '📦', '🚚'
      ],
      emojiTab: 'unicode',
      emojiPopoverVisible: false,
      shopeeStickers: [],
      chatVouchers: [],
      chatProducts: [],
      productKeyword: '',
      productPopoverVisible: false,
      productSearchTimer: null,
      sendingProductKey: '',
      voucherContext: {},
      voucherPopoverVisible: false,
      voucherDialogVisible: false,
      loadingVoucherContext: false,
      voucherForm: { voucherCode: '', title: '客服售后补发券', discountAmount: null, minBasketPrice: 0 },
      sendingVoucherKey: '',
      suggestionDraft: '',
      suggestionChineseTranslation: '',
      suggestionChineseSource: '',
      messageChineseTranslations: {},
      translatingMessageKeys: {},
      feedback: { score: 0, comment: '' },
      configVisible: false,
      configTab: 'agent',
      configAccountKey: '0',
      configForm: defaultAgentConfig(),
      providerVisible: false,
      knowledgeVisible: false,
      humanReplyReviewVisible: false,
      statsVisible: false,
      orderHistoryVisible: false,
      customerProfileVisible: false,
      providerForm: defaultProvider(),
      knowledgeForm: defaultKnowledge(),
      knowledgeAccountKey: '0',
      knowledgeCountry: '',
      humanReplyMemoryFilters: {
        accountKey: '',
        country: '',
        status: 'PENDING',
        pageNum: 1,
        pageSize: 20
      },
      humanReplyMemoryTotal: 0,
      humanReplyReviewForm: defaultHumanReplyReview(),
      statsDays: 30,
      replyStats: {
        generatedCount: 0,
        adoptedCount: 0,
        modifiedCount: 0,
        rejectedCount: 0,
        manualReviewCount: 0,
        sentCount: 0,
        failedCount: 0,
        reviewRequiredCount: 0,
        feedbackCount: 0,
        positiveFeedbackCount: 0,
        negativeFeedbackCount: 0,
        totalTokens: 0,
        approvedMemoryCount: 0,
        pendingMemoryCount: 0,
        adoptionRate: 0,
        modificationRate: 0,
        failureRate: 0,
        reviewRate: 0,
        feedbackCoverageRate: 0,
        positiveFeedbackRate: 0,
        averageScore: 0,
        averageResponseSeconds: 0,
        qualityStatus: 'NEEDS_DATA',
        qualityMessage: ''
      },
      customerNote: { scope: 'SHOP', content: '' },
      savingCustomerNote: false,
      pollingTimer: null,
      searchTimer: null,
      polling: false,
      conversationSelectionVersion: 0,
      conversationListRequestVersion: 0,
      contactSearchRequestVersion: 0,
      conversationRequestVersions: {
        agentConfig: 0,
        messages: 0,
        suggestions: 0,
        orders: 0,
        customerProfile: 0,
        stickers: 0,
        vouchers: 0,
        products: 0
      }
    }
  },
  computed: {
    enabledProviders() {
      return this.providers.filter(item => item.enabled)
    },
    activePlatformName() {
      if (this.filters.platform === 'ALL') return '全部平台'
      const platform = this.platforms.find(item => item.platformCode === this.filters.platform)
      return platform ? platform.displayName : this.filters.platform
    },
    providerName() {
      const provider = this.providers.find(item => item.id === this.agentConfig.providerConfigId)
      return provider ? `${provider.configName} · ${provider.modelName}` : '尚未选择模型'
    },
    canGenerate() {
      return !!this.activeConversation && this.agentConfig.participationLevel !== 'OBSERVER' && !!this.agentConfig.providerConfigId
    },
    activePlatformDescriptor() {
      if (!this.activeConversation) return null
      const code = String(this.activeConversation.platform || this.filters.platform || '').toUpperCase()
      return this.platforms.find(item => String(item.platformCode || '').toUpperCase() === code) || null
    },
    canSendImage() {
      if (!this.activeConversation) return false
      const code = String(this.activeConversation.platform || this.filters.platform || '').toUpperCase()
      // Compatible with a backend process that has not yet restarted and therefore lacks the new capability field.
      if (code === 'SHOPEE') return true
      return !!(this.activePlatformDescriptor && this.activePlatformDescriptor.supportsImageSend)
    },
    imageAccept() {
      return this.activeConversation && this.activeConversation.platform === 'TIKTOK'
        ? 'image/jpeg,image/png,image/gif,image/webp'
        : 'image/jpeg,image/png'
    },
    canUseVideo() { return this.$store.getters.hasFeature('VIDEO') },
    canSendVideo() {
      return this.canUseVideo && !!this.activeConversation &&
        !!(this.activePlatformDescriptor && this.activePlatformDescriptor.supportsVideoSend)
    },
    videoSendUnavailableReason() {
      if (!this.activeConversation || this.canSendVideo) return ''
      return String(this.activeConversation.platform || '').toUpperCase() === 'SHOPEE'
        ? 'Shopee 开放平台不支持发送原生视频，请在 Shopee 卖家中心聊聊中发送'
        : '当前平台暂不支持发送视频'
    },
    canSendProduct() {
      return !!this.activeConversation && !!(this.activePlatformDescriptor && this.activePlatformDescriptor.supportsProductSend)
    },
    canSendVoucher() {
      return !!this.activeConversation && !!(this.activePlatformDescriptor && this.activePlatformDescriptor.supportsVoucherSend)
    },
    voucherMinimumError() {
      const discountAmount = Number(this.voucherForm.discountAmount || 0)
      const minBasketPrice = Number(this.voucherForm.minBasketPrice || 0)
      if (discountAmount > 0 && minBasketPrice > 0 && minBasketPrice <= discountAmount) {
        return '最低消费金额必须大于优惠金额；无门槛券请填 0。'
      }
      return ''
    },
    voucherCanSubmit() {
      return !this.loadingVoucherContext &&
        !this.savingVoucher &&
        !!this.voucherContext.country &&
        Number(this.voucherForm.discountAmount || 0) > 0 &&
        !this.voucherMinimumError
    },
    showSuggestionChineseTranslation() {
      return !!this.suggestionChineseTranslation && this.suggestionChineseSource === this.suggestionDraft.trim()
    },
    visibleContactCandidates() {
      const conversationIds = new Set(this.conversations.map(item => this.normalizeConversationId(item.id)))
      return this.contactCandidates.filter(item => {
        if (this.filters.platform !== 'ALL' && item.platform !== this.filters.platform) return false
        if (this.filters.accountKey && String(item.accountKey) !== String(this.filters.accountKey)) return false
        return !item.conversationId || !conversationIds.has(this.normalizeConversationId(item.conversationId))
      })
    }
  },
  async created() {
    await Promise.all([
      this.loadPlatforms(),
      this.loadProviders(),
      this.loadModelProtocols()
    ])
    await this.loadAccounts()
    await this.loadAgentConfigForActiveShop()
    await this.loadConversations()
    this.startPolling()
  },
  beforeDestroy() {
    if (this.pollingTimer) window.clearInterval(this.pollingTimer)
    if (this.searchTimer) window.clearTimeout(this.searchTimer)
    if (this.quoteHighlightTimer) window.clearTimeout(this.quoteHighlightTimer)
    if (this.productSearchTimer) window.clearTimeout(this.productSearchTimer)
    this.contactSearchRequestVersion += 1
    this.clearPendingImage()
    this.clearPendingVideo()
    this.conversationSelectionVersion += 1
  },
  methods: {
    async openProductDetail(item) {
      if (!this.activeConversation || !item.itemId) return
      const request = ++this.productDetailRequest
      this.productDetailVisible = true
      this.productDetailLoading = true
      this.productDetail = null
      this.productDetailError = ''
      try {
        const res = await getChatProductDetail(this.activeConversation.id, item.itemId)
        if (request === this.productDetailRequest) this.productDetail = res.data
      } catch (e) {
        if (request === this.productDetailRequest) this.productDetailError = '商品详情获取失败，请稍后重新点击商品重试'
      } finally {
        if (request === this.productDetailRequest) this.productDetailLoading = false
      }
    },
    handleSearchInput() {
      if (this.searchTimer) window.clearTimeout(this.searchTimer)
      this.searchTimer = window.setTimeout(() => this.searchConversations(), 350)
    },
    searchConversations() {
      if (this.searchTimer) window.clearTimeout(this.searchTimer)
      this.searchTimer = null
      this.pageNum = 1
      return Promise.all([this.loadConversations(), this.searchOrderContacts()])
    },
    async searchOrderContacts() {
      const keyword = String(this.filters.keyword || '').trim()
      const requestVersion = ++this.contactSearchRequestVersion
      this.contactSearchError = ''
      if (keyword.length < 2) {
        this.contactCandidates = []
        this.loadingContacts = false
        return
      }
      this.loadingContacts = true
      try {
        const res = await searchChatContacts('ORDER', keyword)
        if (requestVersion !== this.contactSearchRequestVersion) return
        this.contactCandidates = res.data || []
      } catch (error) {
        if (requestVersion !== this.contactSearchRequestVersion) return
        this.contactCandidates = []
        this.contactSearchError = '订单客户查询暂时失败'
      } finally {
        if (requestVersion === this.contactSearchRequestVersion) this.loadingContacts = false
      }
    },
    contactCandidateKey(item) {
      return `${item.sourceType || ''}:${item.sourceId || item.conversationId || ''}`
    },
    async openContactConversation(item) {
      if (!item || item.unavailableReason || this.openingContactKey) return
      const key = this.contactCandidateKey(item)
      this.openingContactKey = key
      try {
        const res = await openChatContact({ sourceType: item.sourceType, sourceId: item.sourceId })
        const conversation = res.data
        if (!conversation || conversation.id === undefined || conversation.id === null) {
          throw new Error('对话开启成功，但没有返回会话信息')
        }
        this.filters.keyword = ''
        this.contactCandidates = []
        this.contactSearchError = ''
        this.pageNum = 1
        await this.loadConversations()
        const listed = this.conversations.find(candidate => this.normalizeConversationId(candidate.id) === this.normalizeConversationId(conversation.id))
        if (!listed) this.conversations.unshift(conversation)
        await this.selectConversation(listed || conversation)
        this.$message.success(item.conversationId ? '已打开客户对话' : '已开启客户对话，可以发送消息')
      } finally {
        if (this.openingContactKey === key) this.openingContactKey = ''
      }
    },
    handleParticipationFilterChange() {
      this.pageNum = 1
      return this.loadConversations()
    },
    normalizeConversationId(value) {
      return value === undefined || value === null ? null : String(value)
    },
    beginConversationRequest(type, conversationId) {
      const requestVersion = Number(this.conversationRequestVersions[type] || 0) + 1
      this.conversationRequestVersions[type] = requestVersion
      return {
        type,
        requestVersion,
        selectionVersion: this.conversationSelectionVersion,
        conversationId: this.normalizeConversationId(conversationId)
      }
    },
    isCurrentConversationRequest(request) {
      if (!request || request.selectionVersion !== this.conversationSelectionVersion) return false
      if (request.requestVersion !== this.conversationRequestVersions[request.type]) return false
      const currentId = this.activeConversation
        ? this.normalizeConversationId(this.activeConversation.id)
        : null
      return currentId === request.conversationId
    },
    isActiveConversationId(conversationId) {
      return !!this.activeConversation &&
        this.normalizeConversationId(this.activeConversation.id) === this.normalizeConversationId(conversationId)
    },
    clearConversationDetails() {
      this.clearPendingImage()
      this.clearPendingVideo()
      this.messages = []
      this.customerOrders = []
      this.suggestions = []
      this.activeSuggestion = null
      this.suggestionDraft = ''
      this.suggestionChineseTranslation = ''
      this.suggestionChineseSource = ''
      this.messageChineseTranslations = {}
      this.translatingMessageKeys = {}
      this.quotedMessage = null
      this.highlightedMessageId = ''
      this.customerProfile = defaultCustomerProfile()
      this.agentConfig = defaultAgentConfig()
      this.shopeeStickers = []
      this.chatVouchers = []
      this.chatProducts = []
      this.productKeyword = ''
      this.voucherContext = {}
      this.customerNote.content = ''
      this.emojiPopoverVisible = false
      this.voucherPopoverVisible = false
      this.productPopoverVisible = false
    },
    openImagePicker() {
      if (!this.canSendImage || this.sendingImage || this.sendingVideo || !this.$refs.chatImageInput) return
      this.$refs.chatImageInput.click()
    },
    handleImageSelected(event) {
      const input = event && event.target
      const file = input && input.files && input.files[0]
      if (input) input.value = ''
      if (!file) return
      this.selectPendingImage(file)
    },
    handleReplyPaste(event) {
      if (this.sendingImage || this.sendingVideo) return
      const clipboard = event && event.clipboardData
      const item = clipboard && Array.from(clipboard.items || []).find(candidate =>
        candidate && candidate.kind === 'file' && /^image\//i.test(candidate.type || '')
      )
      if (!item) return
      const file = item.getAsFile && item.getAsFile()
      if (!file) return
      event.preventDefault()
      this.selectPendingImage(file, '粘贴图片')
    },
    selectPendingImage(file, fallbackName) {
      const tiktok = this.activeConversation && this.activeConversation.platform === 'TIKTOK'
      const allowedTypes = tiktok
        ? ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
        : ['image/jpeg', 'image/png']
      if (!allowedTypes.includes(String(file.type || '').toLowerCase())) {
        this.$message.error(tiktok
          ? 'TikTok 仅支持 JPG、JPEG、PNG、GIF、WEBP 图片'
          : 'Shopee 仅支持 JPG、JPEG、PNG 图片')
        return
      }
      if (file.size > 10 * 1024 * 1024) {
        this.$message.error('图片不能超过10MB')
        return
      }
      this.clearPendingImage()
      this.clearPendingVideo()
      if (!file.name && fallbackName) {
        try {
          Object.defineProperty(file, 'name', { value: `${fallbackName}.png` })
        } catch (error) {
          // Clipboard files may expose a readonly name; the browser still uploads them correctly.
        }
      }
      this.pendingImage = { file, previewUrl: window.URL.createObjectURL(file) }
    },
    clearPendingImage() {
      if (this.pendingImage && this.pendingImage.previewUrl) {
        window.URL.revokeObjectURL(this.pendingImage.previewUrl)
      }
      this.pendingImage = null
    },
    async openVideoLibrary() {
      if (!this.canUseVideo) return
      if (!this.activeConversation) return
      this.videoLibraryVisible = true
      await this.loadVideoLibrary()
    },
    async loadVideoLibrary() {
      this.videoLibraryLoading = true
      try {
        const res = await getChatVideoLibrary(this.videoLibraryKeyword)
        this.videoLibrary = res.data || []
      } finally {
        this.videoLibraryLoading = false
      }
    },
    async handleVideoLibraryUpload(event) {
      const input = event && event.target
      const file = input && input.files && input.files[0]
      if (input) input.value = ''
      if (!file || this.videoLibraryUploading) return
      const type = String(file.type || '').toLowerCase()
      if (type !== 'video/mp4' && type !== 'application/mp4' && !String(file.name || '').toLowerCase().endsWith('.mp4')) {
        this.$message.error('仅支持 MP4 视频')
        return
      }
      if (file.size > 100 * 1024 * 1024) {
        this.$message.error('视频不能超过100MB')
        return
      }
      this.videoLibraryUploading = true
      this.videoLibraryUploadPercent = 0
      try {
        await uploadChatVideoAsset(file, '', percent => { this.videoLibraryUploadPercent = percent })
        this.videoLibraryUploadPercent = 100
        this.$message.success('已上传到视频库')
        await this.loadVideoLibrary()
      } finally {
        this.videoLibraryUploading = false
        this.videoLibraryUploadPercent = 0
      }
    },
    async renameVideoLibraryItem(video) {
      try {
        const result = await this.$prompt('请输入视频名称', '重命名视频', {
          inputValue: video.name || '',
          inputPattern: /\S+/,
          inputErrorMessage: '视频名称不能为空',
          inputValidator: value => String(value || '').trim().length <= 200 || '视频名称不能超过200字'
        })
        const res = await renameChatVideoAsset(video.id, String(result.value || '').trim())
        Object.assign(video, res.data || {})
        this.$message.success('视频名称已更新')
      } catch (error) {
        if (error !== 'cancel' && error !== 'close') throw error
      }
    },
    async removeVideoLibraryItem(video) {
      try {
        await this.$confirm(`删除“${video.name}”后将无法再从视频库发送，是否继续？`, '删除视频', { type: 'warning' })
        await deleteChatVideoAsset(video.id)
        this.videoLibrary = this.videoLibrary.filter(item => item.id !== video.id)
        this.$message.success('视频已删除')
      } catch (error) {
        if (error !== 'cancel' && error !== 'close') throw error
      }
    },
    async sendVideoLibraryItem(video) {
      if (!this.activeConversation || this.sendingVideoAssetId) return
      if (!this.canSendVideo) {
        this.$message.warning(this.videoSendUnavailableReason)
        return
      }
      const conversationId = this.activeConversation.id
      const quotedMessageId = this.quotedMessage && this.quotedMessage.messageId
      this.sendingVideoAssetId = video.id
      try {
        await sendChatVideoAsset(conversationId, video.id, quotedMessageId)
        if (this.isActiveConversationId(conversationId) && quotedMessageId && this.quotedMessage && this.quotedMessage.messageId === quotedMessageId) {
          this.quotedMessage = null
        }
        this.videoLibraryVisible = false
        this.$message.success('视频已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        this.sendingVideoAssetId = null
      }
    },
    openVideoPicker() {
      if (!this.canSendVideo || this.sendingVideo || this.sendingImage || !this.$refs.chatVideoInput) return
      this.$refs.chatVideoInput.click()
    },
    handleVideoSelected(event) {
      const input = event && event.target
      const file = input && input.files && input.files[0]
      if (input) input.value = ''
      if (!file) return
      this.selectPendingVideo(file)
    },
    selectPendingVideo(file) {
      const type = String(file.type || '').toLowerCase()
      const name = String(file.name || '').toLowerCase()
      if (type !== 'video/mp4' && type !== 'application/mp4' && !name.endsWith('.mp4')) {
        this.$message.error('仅支持 MP4 视频')
        return
      }
      const maxVideoMb = this.activeConversation && this.activeConversation.platform === 'SHOPEE' ? 30 : 100
      if (file.size > maxVideoMb * 1024 * 1024) {
        this.$message.error(`视频不能超过${maxVideoMb}MB`)
        return
      }
      const previewUrl = window.URL.createObjectURL(file)
      const isTiktok = this.activeConversation && this.activeConversation.platform === 'TIKTOK'
      const probe = document.createElement('video')
      let settled = false
      let metadataTimer = null
      const cleanupProbe = () => {
        if (metadataTimer) window.clearTimeout(metadataTimer)
        probe.onloadedmetadata = null
        probe.onerror = null
        probe.removeAttribute('src')
        try { probe.load() } catch (error) {}
      }
      const acceptVideo = duration => {
        if (settled) return
        settled = true
        cleanupProbe()
        this.clearPendingImage()
        this.clearPendingVideo()
        this.pendingVideo = { file, previewUrl, duration: duration || null }
      }
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => {
        const duration = Number(probe.duration || 0)
        if (isTiktok && (!Number.isFinite(duration) || duration < 1 || duration > 180)) {
          settled = true
          cleanupProbe()
          window.URL.revokeObjectURL(previewUrl)
          this.$message.error('视频时长必须在1秒到3分钟之间')
          return
        }
        acceptVideo(Number.isFinite(duration) && duration > 0 ? duration : null)
      }
      probe.onerror = () => {
        acceptVideo(null)
        this.$message.warning('浏览器无法读取视频时长，仍可尝试发送')
      }
      probe.src = previewUrl
      metadataTimer = window.setTimeout(() => {
        acceptVideo(null)
        this.$message.warning('视频元数据读取较慢，仍可尝试发送')
      }, 5000)
    },
    clearPendingVideo() {
      if (this.pendingVideo && this.pendingVideo.previewUrl) {
        window.URL.revokeObjectURL(this.pendingVideo.previewUrl)
      }
      this.pendingVideo = null
    },
    formatVideoDuration(value) {
      const seconds = Math.max(0, Math.round(Number(value || 0)))
      const minutes = Math.floor(seconds / 60)
      const remainder = String(seconds % 60).padStart(2, '0')
      return `${minutes}:${remainder}`
    },
    formatFileSize(value) {
      const bytes = Number(value || 0)
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
      return `${(bytes / 1024 / 1024).toFixed(1)} MB`
    },
    async sendPendingImage() {
      if (!this.activeConversation || !this.pendingImage || this.sendingImage || this.sendingVideo) return
      const conversationId = this.activeConversation.id
      const pendingImage = this.pendingImage
      const quotedMessageId = this.quotedMessage && this.quotedMessage.messageId
      this.sendingImage = true
      try {
        await sendChatImage(conversationId, pendingImage.file, quotedMessageId)
        if (this.pendingImage === pendingImage) this.clearPendingImage()
        if (this.isActiveConversationId(conversationId) && quotedMessageId &&
          this.quotedMessage && this.quotedMessage.messageId === quotedMessageId) {
          this.quotedMessage = null
        }
        this.$message.success('图片已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        this.sendingImage = false
      }
    },
    async sendPendingVideo() {
      if (!this.activeConversation || !this.pendingVideo || this.sendingVideo || this.sendingImage) return
      const conversationId = this.activeConversation.id
      const pendingVideo = this.pendingVideo
      const quotedMessageId = this.quotedMessage && this.quotedMessage.messageId
      this.sendingVideo = true
      try {
        await sendChatVideo(conversationId, pendingVideo.file, quotedMessageId)
        if (this.pendingVideo === pendingVideo) this.clearPendingVideo()
        if (this.isActiveConversationId(conversationId) && quotedMessageId &&
          this.quotedMessage && this.quotedMessage.messageId === quotedMessageId) {
          this.quotedMessage = null
        }
        this.$message.success('视频已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        this.sendingVideo = false
      }
    },
    startPolling() {
      this.pollingTimer = window.setInterval(async () => {
        if (this.polling || this.syncing || this.loadingConversations || document.hidden) return
        this.polling = true
        try {
          await this.loadConversations({ silent: true })
          if (this.activeConversation && !this.loadingMessages) {
            await Promise.all([
              this.loadMessages({ silent: true, preserveScroll: true }),
              this.loadSuggestions({ preserveDraft: true })
            ])
          }
        } catch (error) {
          // Background refresh is intentionally invisible; the next interval retries.
        } finally {
          this.polling = false
        }
      }, 10000)
    },
    async loadPlatforms() {
      try {
        const res = await getChatPlatforms()
        this.platforms = res.data || []
      } catch (error) {
        this.platforms = [{
          platformCode: 'SHOPEE', displayName: 'Shopee', supportsQuote: false,
          supportsImageSend: true, supportsVideoSend: false, supportsProductSend: true, supportsVoucherSend: true
        }]
      }
    },
    async loadAccounts() {
      if (this.filters.platform === 'ALL') {
        this.accounts = []
        return
      }
      try {
        const res = await getChatPlatformAccounts(this.filters.platform)
        this.accounts = res.data || []
      } catch (error) {
        this.accounts = []
      }
    },
    async loadProviders() {
      const res = await getModelProviders()
      this.providers = res.data || []
    },
    async loadModelProtocols() {
      try {
        const res = await getModelProtocols()
        this.modelProtocols = res.data || []
      } catch (error) {
        this.modelProtocols = [
          { protocol: 'responses', displayName: 'OpenAI Responses' },
          { protocol: 'chat_completions', displayName: 'OpenAI Compatible' }
        ]
      }
    },
    async loadAgentConfigForActiveShop() {
      const activeConversation = this.activeConversation
      const conversationId = activeConversation ? activeConversation.id : null
      const request = this.beginConversationRequest('agentConfig', conversationId)
      const platform = activeConversation ? activeConversation.platform : this.filters.platform
      if (platform === 'ALL') {
        this.agentConfig = defaultAgentConfig()
        return
      }
      const accountKey = activeConversation ? activeConversation.accountKey : (this.filters.accountKey || '0')
      const res = await getAgentConfig(platform, accountKey)
      if (!this.isCurrentConversationRequest(request)) return
      this.agentConfig = Object.assign(defaultAgentConfig(), res.data || {})
    },
    async loadConversations(options = {}) {
      const silent = options.silent === true
      const keyword = this.filters.keyword
      const requestVersion = ++this.conversationListRequestVersion
      if (!silent) {
        this.loadingConversations = true
        this.conversationSearchError = ''
      }
      try {
        const res = await getChatConversations({
          platform: this.filters.platform,
          accountKey: this.filters.accountKey || undefined,
          keyword: keyword || undefined,
          unreadOnly: this.filters.unreadOnly || undefined,
          involvedByMe: this.filters.involvedByMe || undefined,
          markedOnly: this.filters.markedOnly || undefined,
          pageNum: this.pageNum,
          pageSize: this.pageSize
        }, silent || Boolean(keyword))
        if (requestVersion !== this.conversationListRequestVersion || keyword !== this.filters.keyword) return
        this.conversationSearchError = ''
        const page = res.data || {}
        const nextConversations = page.records || []
        if (!silent || this.conversationFingerprint(nextConversations) !== this.conversationFingerprint(this.conversations)) {
          this.conversations = nextConversations
        }
        this.total = Number(page.total || 0)
        if (this.activeConversation) {
          const updated = nextConversations.find(item => item.id === this.activeConversation.id)
          if (updated) this.activeConversation = updated
        }
      } catch (error) {
        if (!keyword) throw error
        if (!silent && requestVersion === this.conversationListRequestVersion && keyword === this.filters.keyword) {
          this.conversationSearchError = '会话搜索暂时失败'
        }
      } finally {
        if (requestVersion === this.conversationListRequestVersion) this.loadingConversations = false
      }
    },
    async selectConversation(item, options = {}) {
      if (!item) return
      if (!options.force && this.isActiveConversationId(item.id)) return
      const selectionVersion = ++this.conversationSelectionVersion
      this.activeConversation = item
      this.switchingConversation = true
      this.clearConversationDetails()
      this.manualReply = ''
      this.feedback = { score: 0, comment: '' }
      const messageTask = this.loadMessages().catch(() => null)
      const backgroundTasks = [
        this.loadSuggestions(), this.loadAgentConfigForActiveShop(),
        this.loadCustomerOrders(), this.loadCustomerProfile(true), this.loadStickers(), this.loadVouchers(), this.loadReshipMark()
      ].map(task => task.catch(() => null))

      await messageTask
      if (selectionVersion === this.conversationSelectionVersion) this.switchingConversation = false
      await Promise.all(backgroundTasks)
    },
    async toggleConversationMark() {
      if (!this.activeConversation || this.markingConversation) return
      this.markingConversation = true
      try {
        const res = this.activeConversation.chatMarked
          ? await unmarkChatConversation(this.activeConversation.id)
          : await markChatConversation(this.activeConversation.id)
        const updated = res.data || {}
        this.activeConversation = Object.assign({}, this.activeConversation, updated)
        const index = this.conversations.findIndex(item => String(item.id) === String(updated.id))
        if (index >= 0) this.$set(this.conversations, index, Object.assign({}, this.conversations[index], updated))
        this.$message.success(updated.chatMarked ? '已标记为待确认' : '已取消聊天标记')
      } finally {
        this.markingConversation = false
      }
    },
    async loadReshipMark() {
      if (!this.activeConversation) { this.reshipMark = null; return }
      const conversationId = this.activeConversation.id
      try {
        const res = await getChatReshipMark(conversationId)
        if (this.isActiveConversationId(conversationId)) this.reshipMark = res.data || null
      } catch (error) {
        if (this.isActiveConversationId(conversationId)) this.reshipMark = null
      }
    },
    async openOrderTracking(order) {
      if (!this.activeConversation || !order || !order.orderSn) return
      this.trackingVisible = true
      this.trackingLoading = true
      this.trackingDetail = null
      try {
        const res = await getChatOrderTracking(this.activeConversation.id, order.orderSn)
        this.trackingDetail = res.data || null
      } finally {
        this.trackingLoading = false
      }
    },
    openReshipMarkDialog() {
      this.reshipReason = (this.reshipMark && this.reshipMark.remark) || ''
      this.reshipMarkDialogVisible = true
    },
    async saveReshipMark() {
      if (!this.activeConversation || !this.reshipReason.trim()) {
        this.$message.warning('请输入补发标记原因')
        return
      }
      this.savingReshipMark = true
      try {
        const res = await saveChatReshipMark(this.activeConversation.id, this.reshipReason.trim())
        this.reshipMark = res.data || null
        this.reshipMarkDialogVisible = false
        this.$message.success('客户补发标记已保存')
      } finally {
        this.savingReshipMark = false
      }
    },
    async removeReshipMark() {
      if (!this.activeConversation || !this.reshipMark) return
      this.savingReshipMark = true
      try {
        await removeChatReshipMark(this.activeConversation.id)
        this.reshipMark = null
        this.reshipReason = ''
        this.reshipMarkDialogVisible = false
        this.$message.success('已取消客户补发标记')
      } finally {
        this.savingReshipMark = false
      }
    },
    async loadStickers() {
      const activeConversation = this.activeConversation
      if (!activeConversation || activeConversation.platform !== 'SHOPEE') {
        this.shopeeStickers = []
        this.loadingStickers = false
        return
      }
      const conversationId = activeConversation.id
      const request = this.beginConversationRequest('stickers', conversationId)
      this.loadingStickers = true
      try {
        const res = await getChatStickers(conversationId)
        if (!this.isCurrentConversationRequest(request)) return
        this.shopeeStickers = res.data || []
      } catch (error) {
        if (this.isCurrentConversationRequest(request)) this.shopeeStickers = []
      } finally {
        if (this.isCurrentConversationRequest(request)) this.loadingStickers = false
      }
    },
    async loadVouchers() {
      const activeConversation = this.activeConversation
      if (!activeConversation) {
        this.chatVouchers = []
        this.loadingVouchers = false
        return
      }
      const conversationId = activeConversation.id
      const request = this.beginConversationRequest('vouchers', conversationId)
      this.loadingVouchers = true
      try {
        const res = await getChatVouchers(conversationId)
        if (!this.isCurrentConversationRequest(request)) return
        this.chatVouchers = res.data || []
      } catch (error) {
        if (this.isCurrentConversationRequest(request)) this.chatVouchers = []
      } finally {
        if (this.isCurrentConversationRequest(request)) this.loadingVouchers = false
      }
    },
    openVoucherPicker() {
      if (!this.canSendVoucher) return
      this.loadVouchers()
    },
    openProductPicker() {
      if (!this.canSendProduct) return
      this.loadChatProducts()
    },
    scheduleProductSearch() {
      if (this.productSearchTimer) window.clearTimeout(this.productSearchTimer)
      this.productSearchTimer = window.setTimeout(() => {
        this.productSearchTimer = null
        this.loadChatProducts()
      }, 300)
    },
    async loadChatProducts() {
      const activeConversation = this.activeConversation
      if (!activeConversation || !this.canSendProduct) {
        this.chatProducts = []
        return
      }
      const conversationId = activeConversation.id
      const keyword = this.productKeyword.trim()
      const request = this.beginConversationRequest('products', conversationId)
      this.loadingProducts = true
      try {
        const res = await getChatProducts(conversationId, keyword)
        if (!this.isCurrentConversationRequest(request) || this.productKeyword.trim() !== keyword) return
        this.chatProducts = res.data || []
      } finally {
        if (this.isCurrentConversationRequest(request)) this.loadingProducts = false
      }
    },
    async sendProduct(product) {
      if (!this.activeConversation || !product || !product.sendable) return
      const conversationId = this.activeConversation.id
      const key = product.itemId
      this.sendingProductKey = key
      try {
        await sendChatProduct(conversationId, product)
        if (!this.isActiveConversationId(conversationId)) return
        this.productPopoverVisible = false
        this.$message.success('商品卡片已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        if (this.sendingProductKey === key) this.sendingProductKey = ''
      }
    },
    async syncCurrentShopProducts() {
      if (!this.activeConversation || !this.canSendProduct) return
      const conversationId = this.activeConversation.id
      this.syncingProducts = true
      try {
        const res = await syncChatProducts(conversationId)
        if (!this.isActiveConversationId(conversationId)) return
        this.$message.success(`已同步 ${Number(res.data || 0)} 个店铺商品/规格`)
        await this.loadChatProducts()
      } finally {
        this.syncingProducts = false
      }
    },
    async loadCustomerProfile(silent = false) {
      const activeConversation = this.activeConversation
      if (!activeConversation) {
        this.customerProfile = defaultCustomerProfile()
        return
      }
      const conversationId = activeConversation.id
      const request = this.beginConversationRequest('customerProfile', conversationId)
      if (!silent) this.loadingCustomerProfile = true
      try {
        const res = await getChatCustomerProfile(conversationId)
        if (!this.isCurrentConversationRequest(request)) return
        this.customerProfile = Object.assign(defaultCustomerProfile(), res.data || {})
        this.activeConversation.customerTags = this.customerProfile.customerTags || []
        this.activeConversation.customerRiskLevel = this.customerProfile.riskLevel || 'LOW'
        const listRow = this.conversations.find(item => String(item.id) === String(conversationId))
        if (listRow) {
          this.$set(listRow, 'customerTags', this.activeConversation.customerTags)
          this.$set(listRow, 'customerRiskLevel', this.activeConversation.customerRiskLevel)
        }
      } finally {
        if (this.isCurrentConversationRequest(request)) this.loadingCustomerProfile = false
      }
    },
    async openCustomerProfile() {
      this.customerProfileVisible = true
      await this.loadCustomerProfile()
    },
    async saveCustomerNote() {
      const content = this.customerNote.content.trim()
      if (!content) {
        this.$message.warning('请输入客户备注')
        return
      }
      const conversationId = this.activeConversation && this.activeConversation.id
      const scope = this.customerNote.scope
      if (!conversationId) return
      this.savingCustomerNote = true
      try {
        await addChatCustomerNote(conversationId, scope, content)
        if (!this.isActiveConversationId(conversationId)) return
        this.customerNote.content = ''
        this.$message.success('客户备注已保存')
        await this.loadCustomerProfile()
      } finally {
        this.savingCustomerNote = false
      }
    },
    removeCustomerNote(note) {
      const conversationId = this.activeConversation && this.activeConversation.id
      this.$confirm('确定删除这条客户备注吗？', '删除备注', { type: 'warning' }).then(async () => {
        await deleteChatCustomerNote(note.id)
        if (!this.isActiveConversationId(conversationId)) return
        this.$message.success('备注已删除')
        await this.loadCustomerProfile()
      }).catch(() => {})
    },
    async loadCustomerOrders() {
      const activeConversation = this.activeConversation
      if (!activeConversation) {
        this.customerOrders = []
        return
      }
      const conversationId = activeConversation.id
      const request = this.beginConversationRequest('orders', conversationId)
      this.loadingOrders = true
      try {
        const res = await getChatCustomerOrders(conversationId, 20)
        if (!this.isCurrentConversationRequest(request)) return
        this.customerOrders = res.data || []
      } finally {
        if (this.isCurrentConversationRequest(request)) this.loadingOrders = false
      }
    },
    openOrderHistory() {
      this.orderHistoryVisible = true
      if (!this.customerOrders.length && !this.loadingOrders) this.loadCustomerOrders()
    },
    async loadMessages(options = {}) {
      const activeConversation = this.activeConversation
      if (!activeConversation) return
      const conversationId = activeConversation.id
      const request = this.beginConversationRequest('messages', conversationId)
      const silent = options.silent === true
      const messageBody = this.$refs.messageBody
      const wasNearBottom = !messageBody || messageBody.scrollHeight - messageBody.scrollTop - messageBody.clientHeight < 48
      const previousScrollTop = messageBody ? messageBody.scrollTop : 0
      if (!silent) this.loadingMessages = true
      try {
        const res = await getChatMessages(conversationId, 100, silent)
        if (!this.isCurrentConversationRequest(request)) return
        const nextMessages = res.data || []
        const changed = this.messageFingerprint(nextMessages) !== this.messageFingerprint(this.messages)
        if (changed) {
          this.messages = nextMessages
          this.$nextTick(() => {
            if (!this.isCurrentConversationRequest(request)) return
            if (!silent || !options.preserveScroll || wasNearBottom) this.scrollMessagesToBottom()
            else if (this.$refs.messageBody) this.$refs.messageBody.scrollTop = previousScrollTop
          })
        } else if (!silent) {
          this.$nextTick(() => {
            if (this.isCurrentConversationRequest(request)) this.scrollMessagesToBottom()
          })
        }
      } finally {
        if (this.isCurrentConversationRequest(request)) this.loadingMessages = false
      }
    },
    async loadSuggestions(options = {}) {
      const activeConversation = this.activeConversation
      if (!activeConversation) return
      const conversationId = activeConversation.id
      const request = this.beginConversationRequest('suggestions', conversationId)
      const res = await getSuggestions(conversationId, options.preserveDraft === true)
      if (!this.isCurrentConversationRequest(request)) return
      const nextSuggestions = res.data || []
      const nextActive = nextSuggestions[0] || null
      const sameSuggestion = this.activeSuggestion && nextActive && this.activeSuggestion.id === nextActive.id
      this.suggestions = nextSuggestions
      this.activeSuggestion = nextActive
      if (!options.preserveDraft || !sameSuggestion) {
        this.suggestionDraft = nextActive ? (nextActive.finalContent || nextActive.suggestedContent || '') : ''
        this.suggestionChineseTranslation = ''
        this.suggestionChineseSource = ''
      }
      if (!sameSuggestion) this.feedback = { score: 0, comment: '' }
    },
    async syncMessages() {
      this.syncing = true
      try {
        const res = await syncChat(this.filters.platform, this.filters.accountKey || undefined)
        const data = res.data || {}
        const text = `同步完成：${data.conversationCount || 0} 个会话，新增 ${data.messageCount || 0} 条消息`
        data.errors && data.errors.length ? this.$message.warning(`${text}，${data.errors.length} 个店铺失败`) : this.$message.success(text)
        await this.loadConversations()
        if (this.activeConversation) await this.selectConversation(this.activeConversation, { force: true })
      } finally {
        this.syncing = false
      }
    },
    async generateReply() {
      if (!this.canGenerate) return
      const conversationId = this.activeConversation.id
      const selectionVersion = this.conversationSelectionVersion
      this.generating = true
      try {
        const inbound = [...this.messages].reverse().find(item => item.direction === 'INBOUND')
        const res = await generateSuggestion(conversationId, inbound ? inbound.messageId : null)
        if (selectionVersion !== this.conversationSelectionVersion || !this.isActiveConversationId(conversationId)) return
        this.activeSuggestion = res.data
        this.suggestionDraft = this.activeSuggestion.suggestedContent || ''
        this.suggestionChineseTranslation = ''
        this.suggestionChineseSource = ''
        await Promise.all([this.loadSuggestions(), this.loadCustomerProfile(true)])
      } finally {
        this.generating = false
      }
    },
    async approveAndSend() {
      if (!this.activeSuggestion || !this.suggestionDraft.trim()) return
      const conversationId = this.activeConversation && this.activeConversation.id
      const suggestionId = this.activeSuggestion.id
      const content = this.suggestionDraft.trim()
      await this.$confirm('确认将这条回复发送给客户吗？', '发送确认', { type: 'warning' })
      if (!this.isActiveConversationId(conversationId) || !this.activeSuggestion || this.activeSuggestion.id !== suggestionId) return
      this.sendingSuggestion = true
      try {
        await approveSuggestion(suggestionId, content, true)
        this.$message.success('回复已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        this.sendingSuggestion = false
      }
    },
    async rejectReply() {
      if (!this.activeSuggestion) return
      const conversationId = this.activeConversation && this.activeConversation.id
      const suggestionId = this.activeSuggestion.id
      await rejectSuggestion(suggestionId)
      if (!this.isActiveConversationId(conversationId)) return
      this.$message.success('已拒绝该建议')
      await this.loadSuggestions()
    },
    async submitFeedback() {
      if (!this.activeSuggestion || this.activeSuggestion.feedbackSubmitted || !this.feedback.score) return
      const conversationId = this.activeConversation && this.activeConversation.id
      const suggestionId = this.activeSuggestion.id
      this.savingFeedback = true
      try {
        await addSuggestionFeedback(suggestionId, {
          score: this.feedback.score,
          adopted: this.activeSuggestion.status === 'SENT' || this.activeSuggestion.status === 'APPROVED',
          comment: this.feedback.comment,
          finalContent: this.suggestionDraft,
          evaluator: 'admin'
        })
        if (!this.isActiveConversationId(conversationId) ||
          !this.activeSuggestion || this.activeSuggestion.id !== suggestionId) return
        this.$set(this.activeSuggestion, 'feedbackSubmitted', true)
        const submittedSuggestion = this.suggestions.find(item => item.id === suggestionId)
        if (submittedSuggestion) this.$set(submittedSuggestion, 'feedbackSubmitted', true)
        this.$message.success('反馈已记录')
        this.feedback = { score: 0, comment: '' }
      } finally {
        this.savingFeedback = false
      }
    },
    async sendManualReply() {
      if (!this.activeConversation || !this.manualReply.trim()) return
      const conversationId = this.activeConversation.id
      const content = this.manualReply.trim()
      const quotedMessageId = this.quotedMessage && this.quotedMessage.messageId
      this.sendingManual = true
      try {
        await sendChatMessage(conversationId, content, quotedMessageId)
        if (this.isActiveConversationId(conversationId) && this.manualReply.trim() === content) {
          this.manualReply = ''
          if (!quotedMessageId || (this.quotedMessage && this.quotedMessage.messageId === quotedMessageId)) {
            this.quotedMessage = null
          }
        }
        this.$message.success('消息已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        this.sendingManual = false
      }
    },
    async translateReply() {
      if (!this.activeConversation || !this.manualReply.trim()) return
      const conversationId = this.activeConversation.id
      const sourceText = this.manualReply.trim()
      const targetLanguage = this.translationTarget
      this.translating = true
      try {
        const res = await translateChatReply(conversationId, sourceText, targetLanguage)
        if (!this.isActiveConversationId(conversationId) || this.manualReply.trim() !== sourceText) return
        this.manualReply = (res.data && res.data.translatedText) || this.manualReply
        const language = this.translationLanguages.find(item => item.value === targetLanguage)
        this.$message.success(`已翻译为${language ? language.label : targetLanguage}`)
      } finally {
        this.translating = false
      }
    },
    async translateSuggestionToChinese() {
      if (!this.activeConversation || !this.activeSuggestion || !this.suggestionDraft.trim()) return
      const conversationId = this.activeConversation.id
      const suggestionId = this.activeSuggestion.id
      const sourceText = this.suggestionDraft.trim()
      this.translatingSuggestion = true
      try {
        const res = await translateChatReply(conversationId, sourceText, 'Simplified Chinese')
        if (!this.isActiveConversationId(conversationId) || !this.activeSuggestion ||
          this.activeSuggestion.id !== suggestionId || this.suggestionDraft.trim() !== sourceText) return
        this.suggestionChineseTranslation = (res.data && res.data.translatedText) || ''
        this.suggestionChineseSource = sourceText
        this.$message.success('已生成中文参考译文')
      } finally {
        this.translatingSuggestion = false
      }
    },
    messageTranslationKey(message, conversationId) {
      const activeConversationId = conversationId || (this.activeConversation && this.activeConversation.id) || ''
      const messageId = message && (message.id || message.messageId || `${message.platformCreatedTime || ''}:${message.textContent || ''}`)
      return `${this.normalizeConversationId(activeConversationId)}:${messageId}`
    },
    canTranslateMessage(message) {
      return !!message && message.direction === 'INBOUND' && !!this.displayMessageText(message)
    },
    messageChineseTranslation(message) {
      return this.messageChineseTranslations[this.messageTranslationKey(message)] || ''
    },
    isTranslatingMessage(message) {
      return !!this.translatingMessageKeys[this.messageTranslationKey(message)]
    },
    async translateMessageToChinese(message) {
      if (!this.activeConversation || !this.canTranslateMessage(message)) return
      const conversationId = this.activeConversation.id
      const sourceText = this.displayMessageText(message).trim()
      const translationKey = this.messageTranslationKey(message, conversationId)
      if (this.translatingMessageKeys[translationKey]) return
      this.$set(this.translatingMessageKeys, translationKey, true)
      try {
        const res = await translateChatReply(conversationId, sourceText, 'Simplified Chinese')
        if (!this.isActiveConversationId(conversationId)) return
        const translatedText = (res.data && res.data.translatedText) || ''
        if (translatedText) this.$set(this.messageChineseTranslations, translationKey, translatedText)
      } finally {
        this.$delete(this.translatingMessageKeys, translationKey)
      }
    },
    async refreshAfterSend(conversationId) {
      const targetConversationId = conversationId || (this.activeConversation && this.activeConversation.id)
      if (!targetConversationId || !this.isActiveConversationId(targetConversationId)) return
      await Promise.all([
        this.loadConversations({ silent: true }),
        this.loadMessages({ silent: true, preserveScroll: true }),
        this.loadSuggestions({ preserveDraft: false }),
        this.loadCustomerProfile(true)
      ])
    },
    insertEmoji(emoji) {
      this.insertReplyText(emoji)
    },
    insertReplyText(text) {
      const input = this.$refs.manualReplyInput && this.$refs.manualReplyInput.$refs.textarea
      const start = input && typeof input.selectionStart === 'number' ? input.selectionStart : this.manualReply.length
      const end = input && typeof input.selectionEnd === 'number' ? input.selectionEnd : start
      this.manualReply = `${this.manualReply.slice(0, start)}${text}${this.manualReply.slice(end)}`
      this.$nextTick(() => {
        const textarea = this.$refs.manualReplyInput && this.$refs.manualReplyInput.$refs.textarea
        if (!textarea) return
        const cursor = start + text.length
        textarea.focus()
        textarea.setSelectionRange(cursor, cursor)
      })
    },
    insertVoucher(voucher) {
      if (!voucher || !voucher.voucherCode) return
      const separator = this.manualReply && !/\s$/.test(this.manualReply) ? '\n' : ''
      this.insertReplyText(`${separator}Here is your voucher code: ${voucher.voucherCode}`)
      this.voucherPopoverVisible = false
      this.voucherDialogVisible = false
    },
    async sendVoucher(voucher) {
      if (!this.activeConversation || !voucher || !voucher.voucherId || this.sendingVoucherKey) return
      const conversationId = this.activeConversation.id
      this.sendingVoucherKey = voucher.voucherId
      try {
        await sendChatVoucher(conversationId, voucher)
        if (!this.isActiveConversationId(conversationId)) return
        this.voucherPopoverVisible = false
        this.voucherDialogVisible = false
        this.$message.success(`${this.platformDisplayName(this.activeConversation.platform)} 原生优惠券卡片已发送`)
        await this.refreshAfterSend(conversationId)
      } finally {
        if (this.sendingVoucherKey === voucher.voucherId) this.sendingVoucherKey = ''
      }
    },
    sourceVoucherLabel(source) {
      if (source === 'HISTORY') return '历史聊天中已使用'
      if (source === 'SHOPEE_CREATED') return '系统创建的客服补发券'
      if (source === 'TIKTOK_API') return 'TikTok 店铺优惠券'
      return '客服补发券'
    },
    voucherListSubtitle(voucher) {
      if (!voucher) return ''
      const parts = [voucher.title || this.sourceVoucherLabel(voucher.source)]
      if (voucher.discountAmount != null) parts.push(`${voucher.currency || ''} ${voucher.discountAmount}`.trim())
      if (voucher.country) parts.push(voucher.country)
      return parts.join(' · ')
    },
    openTiktokVoucherCenter() {
      if (!this.activeConversation || this.activeConversation.platform !== 'TIKTOK') return
      const url = 'https://seller.tiktokshopglobalselling.com/promotion/marketing-tools/voucher'
      const target = window.open(url, '_blank', 'noopener,noreferrer')
      if (target) target.opener = null
    },
    async openVoucherDialog() {
      if (!this.activeConversation || this.activeConversation.platform !== 'SHOPEE') {
        this.$message.warning('当前平台暂不支持创建优惠券')
        return
      }
      const conversationId = this.activeConversation.id
      this.voucherForm = { voucherCode: '', title: '客服售后补发券', discountAmount: null, minBasketPrice: 0 }
      this.voucherContext = {}
      this.voucherPopoverVisible = false
      this.voucherDialogVisible = true
      this.loadingVoucherContext = true
      try {
        const res = await getChatVoucherContext(conversationId)
        if (!this.isActiveConversationId(conversationId)) return
        this.voucherContext = res.data || {}
      } finally {
        if (this.isActiveConversationId(conversationId)) this.loadingVoucherContext = false
      }
    },
    async saveVoucher() {
      if (!this.activeConversation || !this.voucherForm.discountAmount || this.savingVoucher) return
      if (this.voucherMinimumError) {
        this.$message.warning(this.voucherMinimumError)
        return
      }
      const conversationId = this.activeConversation.id
      const context = this.voucherContext
      const amount = Number(this.voucherForm.discountAmount).toFixed(2)
      try {
        await this.$confirm(
          `确认在 ${context.shopName || '当前店铺'}（${context.country || '未知国家'}）创建 ${context.currency || ''} ${amount} 的非公开补发券？总使用上限1次，10分钟后生效，有效7天。`,
          '确认创建优惠券',
          { type: 'warning', confirmButtonText: '确认创建', cancelButtonText: '取消' }
        )
      } catch (error) {
        return
      }
      this.savingVoucher = true
      try {
        const res = await saveChatVoucher(conversationId, this.voucherForm)
        if (!this.isActiveConversationId(conversationId)) return
        const voucher = res.data
        this.chatVouchers = [voucher, ...this.chatVouchers.filter(item => item.voucherCode !== voucher.voucherCode)]
        try {
          await this.sendVoucher(voucher)
        } catch (error) {
          this.voucherDialogVisible = false
          this.$message.warning('优惠券已创建成功，但原生卡片发送失败；可从优惠券列表重新发送，请勿重复创建。')
          return
        }
      } finally {
        this.savingVoucher = false
      }
    },
    async sendShopeeSticker(sticker) {
      if (!this.activeConversation || !sticker || this.sendingStickerKey) return
      const conversationId = this.activeConversation.id
      const key = `${sticker.stickerPackageId}:${sticker.stickerId}`
      this.sendingStickerKey = key
      try {
        await sendChatSticker(conversationId, sticker)
        if (this.isActiveConversationId(conversationId)) this.emojiPopoverVisible = false
        this.$message.success('Shopee贴纸已发送')
        await this.refreshAfterSend(conversationId)
      } finally {
        this.sendingStickerKey = ''
      }
    },
    openConfig(tab = 'agent') {
      this.configTab = tab
      this.configAccountKey = this.activeConversation ? this.activeConversation.accountKey : (this.filters.accountKey || '0')
      this.configVisible = true
      this.loadAgentConfig()
      if (tab === 'knowledge') {
        this.knowledgeAccountKey = this.configAccountKey
        this.loadKnowledge()
      } else if (tab === 'human-memory') {
        this.humanReplyMemoryFilters.accountKey = this.configAccountKey === '0' ? '' : this.configAccountKey
        this.reloadHumanReplyMemories()
      }
    },
    handleConfigTabClick(tab) {
      if (tab.name === 'knowledge') {
        this.knowledgeAccountKey = this.configAccountKey
        this.loadKnowledge()
      } else if (tab.name === 'human-memory') {
        this.humanReplyMemoryFilters.accountKey = this.configAccountKey === '0' ? '' : this.configAccountKey
        this.reloadHumanReplyMemories()
      }
    },
    async loadKnowledge() {
      const res = await getChatKnowledge({
        platform: this.filters.platform,
        accountKey: this.knowledgeAccountKey || undefined,
        country: this.knowledgeCountry || undefined
      })
      this.knowledgeList = res.data || []
    },
    openKnowledgeForm(row) {
      this.knowledgeForm = row
        ? Object.assign(defaultKnowledge(), row)
        : Object.assign(defaultKnowledge(), {
          platform: this.filters.platform,
          accountKey: this.knowledgeAccountKey || '0',
          country: this.knowledgeCountry || '*'
        })
      this.knowledgeVisible = true
    },
    async saveKnowledge() {
      if (!this.knowledgeForm.title.trim() || !this.knowledgeForm.answer.trim()) {
        this.$message.warning('请填写问题主题和标准答案')
        return
      }
      this.savingKnowledge = true
      try {
        const payload = Object.assign({}, this.knowledgeForm, { platform: this.filters.platform })
        if (payload.id) await updateChatKnowledge(payload.id, payload)
        else await createChatKnowledge(payload)
        this.$message.success('知识条目已保存')
        this.knowledgeVisible = false
        await this.loadKnowledge()
      } finally {
        this.savingKnowledge = false
      }
    },
    removeKnowledge(row) {
      this.$confirm(`确定删除知识“${row.title}”吗？`, '删除知识', { type: 'warning' }).then(async () => {
        await deleteChatKnowledge(row.id)
        this.$message.success('知识条目已删除')
        await this.loadKnowledge()
      }).catch(() => {})
    },
    async loadHumanReplyMemories() {
      this.loadingHumanReplyMemories = true
      try {
        const res = await getHumanReplyMemories({
          platform: this.filters.platform,
          accountKey: this.humanReplyMemoryFilters.accountKey || undefined,
          country: this.humanReplyMemoryFilters.country || undefined,
          status: this.humanReplyMemoryFilters.status,
          pageNum: this.humanReplyMemoryFilters.pageNum,
          pageSize: this.humanReplyMemoryFilters.pageSize
        })
        const page = res.data || {}
        this.humanReplyMemories = page.records || []
        this.humanReplyMemoryTotal = Number(page.total || 0)
      } finally {
        this.loadingHumanReplyMemories = false
      }
    },
    reloadHumanReplyMemories() {
      this.humanReplyMemoryFilters.pageNum = 1
      return this.loadHumanReplyMemories()
    },
    changeHumanReplyMemoryPage(page) {
      this.humanReplyMemoryFilters.pageNum = page
      this.loadHumanReplyMemories()
    },
    async extractHistoricalHumanReplies() {
      this.extractingHumanReplyMemories = true
      try {
        const res = await extractHumanReplyMemories({
          platform: this.filters.platform,
          accountKey: this.humanReplyMemoryFilters.accountKey || undefined,
          days: 30
        })
        const result = res.data || {}
        this.$message.success(`已扫描 ${result.scannedCount || 0} 条回复，提取 ${result.candidateCount || 0} 条学习候选`)
        this.humanReplyMemoryFilters.status = 'PENDING'
        await this.reloadHumanReplyMemories()
      } finally {
        this.extractingHumanReplyMemories = false
      }
    },
    openHumanReplyReview(row) {
      this.humanReplyReviewForm = Object.assign(defaultHumanReplyReview(), {
        id: row.id,
        accountKey: row.accountKey,
        title: (row.question || '').slice(0, 200),
        keywords: row.keywords || '',
        answer: row.answer || '',
        country: row.country || '*',
        priority: Math.min(30, Number(row.occurrenceCount || 1) * 5),
        containsSensitiveData: !!row.containsSensitiveData
      })
      this.humanReplyReviewVisible = true
    },
    async approveHumanReply() {
      if (!this.humanReplyReviewForm.title.trim() || !this.humanReplyReviewForm.answer.trim()) {
        this.$message.warning('请确认知识标题和标准答案')
        return
      }
      this.savingHumanReplyReview = true
      try {
        const payload = {
          title: this.humanReplyReviewForm.title,
          keywords: this.humanReplyReviewForm.keywords,
          answer: this.humanReplyReviewForm.answer,
          country: this.humanReplyReviewForm.country || '*',
          priority: this.humanReplyReviewForm.priority
        }
        await approveHumanReplyMemory(this.humanReplyReviewForm.id, payload)
        this.$message.success('已审核入库，后续 AI 回复会按店铺和国家检索使用')
        this.humanReplyReviewVisible = false
        await this.loadHumanReplyMemories()
      } finally {
        this.savingHumanReplyReview = false
      }
    },
    rejectHumanReply(row) {
      this.$confirm('确定忽略这条人工回复学习候选吗？', '忽略候选', { type: 'warning' }).then(async () => {
        await rejectHumanReplyMemory(row.id)
        this.$message.success('已忽略')
        await this.loadHumanReplyMemories()
      }).catch(() => {})
    },
    accountDisplayName(accountKey) {
      const account = this.accounts.find(item => String(item.accountId) === String(accountKey))
      return account ? account.displayName : (accountKey || '未知店铺')
    },
    async openStats() {
      this.statsVisible = true
      await this.loadStats()
    },
    async loadStats() {
      this.loadingStats = true
      try {
        const res = await getChatReplyStats({
          platform: this.filters.platform,
          accountKey: this.filters.accountKey || undefined,
          days: this.statsDays
        })
        this.replyStats = Object.assign({}, this.replyStats, res.data || {})
      } finally {
        this.loadingStats = false
      }
    },
    async loadAgentConfig() {
      const res = await getAgentConfig(this.filters.platform, this.configAccountKey)
      this.configForm = Object.assign(defaultAgentConfig(), res.data || {})
    },
    async saveConfig() {
      if (this.configForm.participationLevel !== 'OBSERVER' && !this.configForm.providerConfigId) {
        this.$message.warning('请选择回复模型')
        return
      }
      this.savingConfig = true
      try {
        await saveAgentConfig(this.filters.platform, this.configAccountKey, this.configForm)
        this.$message.success('Agent 配置已保存')
        await this.loadAgentConfigForActiveShop()
      } finally {
        this.savingConfig = false
      }
    },
    openProviderForm(provider) {
      this.providerForm = provider ? Object.assign(defaultProvider(), provider) : defaultProvider()
      this.providerVisible = true
    },
    openOpenAiPreset() {
      this.providerForm = defaultProvider()
      this.providerForm.configName = 'OpenAI Responses'
      this.providerForm.modelName = 'gpt-5.6-luna'
      this.providerForm.defaultFlag = true
      this.providerVisible = true
    },
    changeProviderProtocol(protocol) {
      this.providerForm.apiPath = protocol === 'responses' ? '/v1/responses' : '/v1/chat/completions'
    },
    isDeepSeekProProvider(provider) {
      const model = String((provider && provider.modelName) || '').toLowerCase()
      const baseUrl = String((provider && provider.baseUrl) || '').toLowerCase()
      return model.indexOf('deepseek-') === 0 && model.indexOf('pro') >= 0 &&
        (baseUrl.indexOf('api.deepseek.com') >= 0 || provider.providerType === 'openai_compatible')
    },
    normalizeProviderCompatibility(provider) {
      if (!this.isDeepSeekProProvider(provider)) return false
      let changed = false
      if (provider.apiProtocol !== 'chat_completions') {
        provider.apiProtocol = 'chat_completions'
        changed = true
      }
      if (!provider.apiPath || provider.apiPath === '/v1/responses' || provider.apiPath === '/responses') {
        provider.apiPath = '/v1/chat/completions'
        changed = true
      }
      if (!provider.maxOutputTokens || provider.maxOutputTokens < 500) {
        provider.maxOutputTokens = 500
        changed = true
      }
      let extraBody = {}
      if (provider.extraBodyJson && provider.extraBodyJson.trim()) {
        try {
          extraBody = JSON.parse(provider.extraBodyJson)
        } catch (e) {
          return changed
        }
      }
      const normalizedExtraBody = Object.assign({}, extraBody, {
        thinking: { type: 'disabled' },
        response_format: { type: 'json_object' }
      })
      const serialized = JSON.stringify(normalizedExtraBody)
      if (provider.extraBodyJson !== serialized) {
        provider.extraBodyJson = serialized
        changed = true
      }
      return changed
    },
    async saveProvider() {
      if (!this.providerForm.configName || !this.providerForm.baseUrl || !this.providerForm.modelName) {
        this.$message.warning('请填写配置名称、Base URL 和模型名称')
        return
      }
      this.savingProvider = true
      try {
        const payload = Object.assign({}, this.providerForm)
        const compatibilityAdjusted = this.normalizeProviderCompatibility(payload)
        const id = payload.id
        delete payload.id
        delete payload.apiKeyConfigured
        if (id) await updateModelProvider(id, payload)
        else await createModelProvider(payload)
        this.$message.success(compatibilityAdjusted ? '模型配置已保存，并已自动适配 DeepSeek Pro' : '模型配置已保存')
        this.providerVisible = false
        await this.loadProviders()
      } finally {
        this.savingProvider = false
      }
    },
    async handlePlatformChange() {
      this.filters.accountKey = ''
      this.configAccountKey = '0'
      await this.loadAccounts()
      this.handleAccountChange()
    },
    handleAccountChange() {
      this.conversationSelectionVersion += 1
      this.pageNum = 1
      this.activeConversation = null
      this.switchingConversation = false
      this.loadingMessages = false
      this.loadingOrders = false
      this.loadingCustomerProfile = false
      this.loadingStickers = false
      this.clearConversationDetails()
      this.manualReply = ''
      this.loadAgentConfigForActiveShop()
      this.searchConversations()
    },
    changePage(page) {
      this.pageNum = page
      this.loadConversations()
    },
    scrollMessagesToBottom() {
      const el = this.$refs.messageBody
      if (el) el.scrollTop = el.scrollHeight
    },
    conversationFingerprint(items) {
      return (items || []).map(item => [item.id, item.latestMessageId, item.unreadCount, item.lastMessageTime].join(':')).join('|')
    },
    messageFingerprint(items) {
      return (items || []).map(item => [
        item.id, item.messageId, item.messageStatus, item.quotedMessageId, item.quotedMessageJson
      ].join(':')).join('|')
    },
    avatarText(name) {
      return name ? name.slice(0, 1).toUpperCase() : '?'
    },
    platformLogo(platform) {
      return String(platform || '').toUpperCase() === 'TIKTOK'
        ? require('@/assets/img/tiktok-shop-logo.svg')
        : require('@/assets/img/shopee-logo.svg')
    },
    platformDisplayName(platformCode) {
      const platform = this.platforms.find(item => item.platformCode === platformCode)
      return platform ? platform.displayName : (platformCode || '平台')
    },
    formatTime(value) {
      return value ? dayjs(value).format('MM-DD HH:mm') : ''
    },
    formatOrderTime(value) {
      if (!value) return ''
      const numeric = Number(value)
      const date = Number.isFinite(numeric) ? dayjs(numeric < 100000000000 ? numeric * 1000 : numeric) : dayjs(value)
      return date.format('YYYY-MM-DD HH:mm')
    },
    orderAmount(order) {
      const amount = Number(order && order.totalAmount)
      return `${(order && order.currency) || ''} ${Number.isFinite(amount) ? amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}`.trim()
    },
    orderStatusLabel(status) {
      const labels = {
        UNPAID: '待付款', READY_TO_SHIP: '待发货', PROCESSED: '处理中', SHIPPED: '运输中',
        TO_CONFIRM_RECEIVE: '待收货', COMPLETED: '已完成', IN_CANCEL: '取消中', CANCELLED: '已取消',
        CANCEL: '已取消', ON_HOLD: '暂挂', AWAITING_SHIPMENT: '待发货', PARTIALLY_SHIPPING: '部分发货',
        AWAITING_COLLECTION: '待揽收', IN_TRANSIT: '运输中', DELIVERED: '已送达', PACKED: '待揽收（已打包）'
      }
      return labels[String(status || '').toUpperCase()] || status || '未知状态'
    },
    orderStatusType(status) {
      const value = String(status || '').toUpperCase()
      if (value === 'COMPLETED') return 'success'
      if (value === 'CANCELLED' || value === 'CANCEL' || value === 'IN_CANCEL') return 'danger'
      if (value === 'UNPAID') return 'warning'
      return 'info'
    },
    shortTime(value) {
      if (!value) return ''
      return dayjs(value).isSame(dayjs(), 'day') ? dayjs(value).format('HH:mm') : dayjs(value).format('MM-DD')
    },
    messageTypeLabel(type) {
      const labels = { text: '文本消息', image: '[图片]', video: '[视频]', bundle_message: '[组合消息]', item: '[商品]', product: '[商品]', variation_card: '[商品]', order: '[订单]', sticker: '[表情]', notification: '[系统通知]', voucher: '[优惠券]', new_voucher: '[优惠券]' }
      return labels[type] || (type ? `[${type}]` : '暂无消息')
    },
    conversationMessagePreview(conversation) {
      const content = conversation && conversation.latestMessageContent
      if (!content || /^\[(video|voucher|new_voucher|bundle_message)\]$/i.test(content)) {
        return this.messageTypeLabel(conversation && conversation.latestMessageType)
      }
      return content
    },
    conversationShopName(conversation) {
      if (conversation && conversation.shopName) return conversation.shopName
      const account = conversation && this.accounts.find(item => item.accountId === conversation.accountKey)
      if (account) return account.displayName
      const platform = this.platforms.find(item => item.platformCode === conversation.platform)
      return `${platform ? platform.displayName : (conversation.platform || '平台')} 店铺`
    },
    messageContent(message) {
      const raw = message && (message.contentJson || (message.textContent && message.textContent.trim().startsWith('{') ? message.textContent : ''))
      if (!raw) return {}
      try { return JSON.parse(raw) } catch (error) { return {} }
    },
    parseJsonObject(value) {
      if (!value) return null
      if (typeof value === 'object') return value
      try { return JSON.parse(value) } catch (error) { return null }
    },
    compactQuoteText(value) {
      const text = String(value || '').replace(/\s+/g, ' ').trim()
      if (!text) return '原消息内容暂未同步'
      return text.length > 140 ? `${text.slice(0, 140)}…` : text
    },
    quoteSenderLabel(message) {
      if (!message) return '原消息'
      if (message.direction === 'OUTBOUND') return '客服'
      if (message.direction === 'INBOUND') {
        return (this.activeConversation && this.activeConversation.customerName) || '客户'
      }
      return '原消息'
    },
    messageQuoteText(message) {
      const text = this.displayMessageText(message)
      if (text) return this.compactQuoteText(text)
      const rich = this.richMessage(message)
      if (rich) return this.compactQuoteText([rich.label, rich.detail].filter(Boolean).join(' · '))
      return this.messageTypeLabel(message && message.messageType)
    },
    canQuoteMessage(message) {
      if (!message || !message.messageId || this.isNotification(message) || !this.activeConversation) return false
      const platformCode = this.activeConversation.platform || this.filters.platform
      const normalizedPlatformCode = String(platformCode || '').trim().toUpperCase()
      const platform = this.platforms.find(item => String(item.platformCode || '').trim().toUpperCase() === normalizedPlatformCode)
      return !!(platform && platform.supportsQuote)
    },
    quoteMessage(message) {
      if (!this.canQuoteMessage(message)) return
      this.quotedMessage = {
        messageId: message.messageId,
        sender: this.quoteSenderLabel(message),
        text: this.messageQuoteText(message)
      }
      this.$nextTick(() => {
        if (this.$refs.manualReplyInput && this.$refs.manualReplyInput.focus) this.$refs.manualReplyInput.focus()
      })
    },
    cancelQuote() {
      this.quotedMessage = null
    },
    messageQuotedInfo(message) {
      if (!message) return null
      const content = this.messageContent(message)
      const rawMessage = this.parseJsonObject(message.rawJson) || {}
      const rawMessageContent = this.parseJsonObject(rawMessage.content) || {}
      const rawQuoted = this.parseJsonObject(
        message.quotedMessageJson || content.quoted_msg || rawMessage.quoted_msg || rawMessageContent.quoted_msg
      )
      const quotedId = message.quotedMessageId || content.quoted_msg_id ||
        rawMessageContent.quoted_msg_id ||
        (rawQuoted && (rawQuoted.message_id || rawQuoted.id))
      if (!quotedId) return null
      const localMessage = this.messages.find(item => String(item.messageId) === String(quotedId))
      if (localMessage) {
        return {
          messageId: localMessage.messageId,
          sender: this.quoteSenderLabel(localMessage),
          text: this.messageQuoteText(localMessage)
        }
      }
      const quotedContent = rawQuoted && this.parseJsonObject(rawQuoted.content)
      const quotedType = rawQuoted && (rawQuoted.type || rawQuoted.message_type)
      const quotedText = quotedContent && (quotedContent.text || quotedContent.item_name || quotedContent.name)
      const direction = rawQuoted && rawQuoted.direction
      return {
        messageId: quotedId,
        sender: direction === 'OUTBOUND' ? '客服' : direction === 'INBOUND'
          ? ((this.activeConversation && this.activeConversation.customerName) || '客户') : '原消息',
        text: this.compactQuoteText(quotedText || (quotedType ? this.messageTypeLabel(quotedType) : ''))
      }
    },
    scrollToQuotedMessage(info) {
      if (!info || !info.messageId || !this.$refs.messageBody) return
      const targetId = String(info.messageId)
      const target = Array.from(this.$refs.messageBody.querySelectorAll('[data-message-id]'))
        .find(item => String(item.dataset.messageId) === targetId)
      if (!target) {
        this.$message.info('原消息不在当前加载范围')
        return
      }
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      this.highlightedMessageId = targetId
      if (this.quoteHighlightTimer) window.clearTimeout(this.quoteHighlightTimer)
      this.quoteHighlightTimer = window.setTimeout(() => {
        if (this.highlightedMessageId === targetId) this.highlightedMessageId = ''
      }, 1800)
    },
    displayMessageText(message) {
      if (!message || !message.textContent) return ''
      return message.textContent.trim().startsWith('{') ? '' : message.textContent
    },
    isNotification(message) {
      return String(message && message.messageType || '').toLowerCase() === 'notification'
    },
    notificationText(message) {
      const content = this.messageContent(message)
      const type = String(content.notification_type || '').toLowerCase()
      if (type === 'join') {
        const sender = String(content.notification_for_sender || '')
        const marker = ' has joined'
        const operator = sender.includes(marker) ? sender.slice(0, sender.indexOf(marker)) : ''
        return operator ? `客服 ${operator} 已加入会话` : '客服已加入会话'
      }
      if (type === 'leave') return '客服已离开会话'
      if (type === 'buyer_has_contacted_customer_service') return '客户已联系 Shopee 官方客服'
      if (type === 'conversation_resolved') return '会话已结束'
      return content.notification_for_sender || content.notification_for_receiver || message.textContent || 'Shopee 系统通知'
    },
    richMessage(message) {
      if (!message) return null
      const content = this.messageContent(message)
      const type = String(message.messageType || '').toLowerCase()
      const imageUrl = this.safeHttpUrl(content.image_url || content.imageUrl || content.url)
      const videoUrl = this.safeHttpUrl(content.video_url || content.videoUrl || (type === 'video' && content.url))
      if (type === 'video' || videoUrl) {
        return {
          label: '视频消息',
          detail: '点击视频可直接播放',
          videoUrl,
          url: videoUrl,
          linkLabel: '新窗口打开'
        }
      }
      if (type === 'bundle_message' || Array.isArray(content.messages)) {
        const count = Array.isArray(content.messages) ? content.messages.length : 0
        return {
          label: '组合消息',
          detail: count ? `包含 ${count} 条消息` : '包含多条消息',
          meta: content.shop_chat_bot_replied ? '店铺机器人已回复' : '子消息内容暂未同步，请到 Shopee 聊聊查看'
        }
      }
      if (type === 'sticker' || content.sticker_id) {
        return { label: 'Shopee表情', imageUrl, hideCopy: true }
      }
      if (type === 'image' || (imageUrl && !content.item_id && !content.product_id && !content.item_card_v2 && !content.order_sn && !['item', 'product', 'product_card', 'variation_card', 'buyer_enter_from_product'].includes(type))) {
        return { label: '聊天图片', imageUrl, hideCopy: true }
      }
      const voucher = content.voucher && typeof content.voucher === 'object' ? content.voucher : content
      if (type === 'voucher' || type === 'new_voucher' || voucher.voucher_code || voucher.voucher_id) {
        const title = this.voucherMessageTitle(content)
        const meta = []
        if (voucher.voucher_id) meta.push(`优惠券ID ${voucher.voucher_id}`)
        if (Array.isArray(content.item_card_v2s) && content.item_card_v2s.length) meta.push(`附带 ${content.item_card_v2s.length} 个推荐商品`)
        return {
          label: title,
          detail: voucher.voucher_code ? `券码 ${voucher.voucher_code}` : '优惠券信息',
          meta: meta.join(' · '),
          linkLabel: ''
        }
      }
      const card = content.item_card_v2 || {}
      if (type === 'item' || type === 'product' || type === 'product_card' || type === 'variation_card' || type === 'buyer_enter_from_product' || content.item_id || content.product_id || card.item_id) {
        const itemId = content.item_id || content.product_id || card.item_id
        const name = content.item_name || content.name || (card.name && card.name.text)
        const meta = []
        const details = []
        const rating = content.rating != null ? content.rating : (card.review_bar && card.review_bar.rating_score)
        const stock = content.stock != null ? content.stock : card.stock
        const itemSku = content.item_sku || content.seller_sku
        const variantName = content.variant_name || content.sku_name || content.specification
        const variantSku = content.variant_sku
        if (itemSku) details.push(`SKU：${itemSku}`)
        if (variantName) details.push(`规格：${variantName}`)
        if (variantSku && variantSku !== itemSku) details.push(`规格 SKU：${variantSku}`)
        if (!details.length && itemId) details.push(`商品编号 ${itemId}`)
        if (rating != null) meta.push(`评分 ${rating}`)
        if (stock != null) meta.push(`库存 ${stock}`)
        if (Number(content.variant_count) > 1 && !variantName) meta.push(`${content.variant_count} 个规格`)
        if (type === 'buyer_enter_from_product' || content.entry_product) meta.unshift('咨询入口商品')
        return {
          label: name || (type === 'buyer_enter_from_product' ? '客户从此商品进入咨询' : '商品'),
          itemId,
          priceText: this.productPrice(content, card),
          detail: details.join(' · '),
          meta: meta.join(' · '),
          imageUrl: this.safeHttpUrl(content.image_url || content.imageUrl || content.product_image),
          url: this.safeHttpUrl(content.item_url || content.product_url || content.product_link || content.url) || this.shopeeProductUrl(content, itemId, message),
          linkLabel: '查看商品'
        }
      }
      if (type === 'order' || content.order_sn) {
        return {
          label: '订单信息',
          detail: content.order_sn ? `订单号 ${content.order_sn}` : '',
          imageUrl: this.safeHttpUrl(content.image_url || content.imageUrl),
          url: this.safeHttpUrl(content.order_url || content.url)
        }
      }
      return null
    },
    localizedMessageText(value) {
      if (!value) return ''
      if (typeof value === 'string') return value
      const translations = Array.isArray(value.translated_text) ? value.translated_text : []
      const chinese = translations.find(item => /^(zh-hans|zh-cn)$/i.test(item.translated_language || ''))
      return (chinese && chinese.translated_text) || value.text || ''
    },
    voucherMessageTitle(content) {
      const title = this.localizedMessageText(content && (content.title || content.coupon_title))
      if (/voucher\s+(?:is\s+)?still\s+available/i.test(title)) return '优惠券仍可使用'
      if (/voucher\s+has\s+been\s+returned/i.test(title)) return '优惠券已退回'
      if (title) return title
      return Number(content && content.scene_type) === 2 ? '优惠券已退回' : '优惠券'
    },
    productPrice(content, card) {
      let price = content.price || content.product_lowest_price || content.product_highest_price
      let currency = content.currency
      if ((price == null || price === '') && card.display_price) {
        price = Number(card.display_price.discount_price || 0) / 100000
        currency = currency || card.display_price.currency
      }
      if (price == null || price === '' || Number(price) === 0) return ''
      const value = Number(price)
      const formatted = Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : price
      return `${currency || ''} ${formatted}`.trim()
    },
    shopeeProductUrl(content, itemId, message) {
      const shopId = content.shop_id || (content.item_card_v2 && content.item_card_v2.shop_id)
      if (!shopId || !itemId) return ''
      const domains = {
        SG: 'shopee.sg', PH: 'shopee.ph', VN: 'shopee.vn', TH: 'shopee.co.th',
        ID: 'shopee.co.id', MY: 'shopee.com.my', TW: 'shopee.tw', BR: 'shopee.com.br',
        MX: 'shopee.com.mx', CO: 'shopee.com.co', CL: 'shopee.cl'
      }
      let raw = {}
      try { raw = message && message.rawJson ? JSON.parse(message.rawJson) : {} } catch (error) { raw = {} }
      const region = String(content.region || raw.region || 'SG').toUpperCase()
      return `https://${domains[region] || domains.SG}/product/${shopId}/${itemId}`
    },
    safeHttpUrl(value) {
      return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : ''
    },
    hideBrokenImage(event) {
      event.target.style.display = 'none'
    },
    modeLabel(level) {
      return { OBSERVER: '陪跑', COPILOT: '半参与', AUTOPILOT: '全参与' }[level] || '陪跑'
    },
    intentLabel(intent) {
      return {
        REFUND: '退款', SHIPPING_URGE: '催发货', PRODUCT_INQUIRY: '商品咨询',
        COMPLAINT: '投诉', OTHER: '其他'
      }[intent] || intent
    },
    riskLevelLabel(level) {
      return { LOW: '低风险', MEDIUM: '中风险', HIGH: '高风险' }[level] || '待评估'
    },
    riskTagType(level) {
      return { LOW: 'success', MEDIUM: 'warning', HIGH: 'danger' }[level] || 'info'
    },
    customerTagClass(tag) {
      if (['高风险', '难缠', '高退货率'].includes(tag)) return 'danger'
      if (tag === '下单5次+') return 'vip'
      return 'normal'
    },
    qualityStatusLabel(status) {
      return {
        NEEDS_DATA: '数据不足', POOR: '需改进', WATCH: '观察中', READY: '可扩大试用'
      }[status] || '等待评估'
    },
    qualityAlertType(status) {
      return { NEEDS_DATA: 'info', POOR: 'error', WATCH: 'warning', READY: 'success' }[status] || 'info'
    },
    percent(value) {
      return `${(Number(value || 0) * 100).toFixed(1)}%`
    },
    duration(value) {
      const seconds = Number(value || 0)
      if (seconds < 60) return `${seconds.toFixed(1)} 秒`
      if (seconds < 3600) return `${(seconds / 60).toFixed(1)} 分钟`
      return `${(seconds / 3600).toFixed(1)} 小时`
    },
    modeDescription(level) {
      return {
        OBSERVER: '只保存消息和人工回复，不产生模型调用费用。',
        COPILOT: '新客户消息会生成建议，由人工修改并确认是否发送。',
        AUTOPILOT: '满足置信度和风险规则时自动发送，否则进入人工复核。'
      }[level]
    },
    modeTagType(level) {
      return { OBSERVER: 'info', COPILOT: 'warning', AUTOPILOT: 'success' }[level] || 'info'
    },
    suggestionStatusLabel(status) {
      return {
        GENERATING: '生成中', GENERATED: '待确认', REVIEW_REQUIRED: '需复核', APPROVED: '已采纳',
        SENT: '已发送', REJECTED: '已拒绝', FAILED: '生成失败', SEND_FAILED: '发送失败'
      }[status] || status
    },
    suggestionStatusType(status) {
      if (status === 'SENT' || status === 'APPROVED') return 'success'
      if (status === 'FAILED' || status === 'SEND_FAILED' || status === 'REJECTED') return 'danger'
      return 'warning'
    }
  }
}
</script>

<style lang="less" scoped>
.chat-page {
  min-height: calc(100vh - 120px);
  padding: 18px;
  color: #25313a;
  background: #f2f4f6;
}

.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 54px;
  margin-bottom: 12px;
}

.title-block { display: flex; align-items: baseline; gap: 10px; }
.title-block h2 { margin: 0; font-size: 22px; letter-spacing: 0; }
.title-block span { color: #7a8791; font-size: 13px; }
.toolbar-actions { display: flex; gap: 10px; }
.toolbar-actions .el-button { margin: 0; }
.chat-workbench {
  display: grid;
  grid-template-columns: 310px minmax(420px, 1fr) 360px;
  height: calc(100vh - 204px);
  min-height: 590px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #dce2e6;
  border-radius: 6px;
}

.conversation-panel,
.message-panel,
.assistant-panel { min-width: 0; min-height: 0; }
.conversation-panel { display: flex; flex-direction: column; border-right: 1px solid #e2e7ea; }
.assistant-panel { display: flex; flex-direction: column; border-left: 1px solid #e2e7ea; background: #fafbfc; }
.message-panel { display: flex; flex-direction: column; background: #f7f8f9; }

.conversation-filters { padding: 14px; border-bottom: 1px solid #e8ecef; background: #fff; }
.filter-row { display: grid; grid-template-columns: 88px minmax(0, 1fr) auto; align-items: center; gap: 8px; margin-top: 10px; }
.filter-row .el-select { width: 100%; }
.contact-search-results { flex: 0 0 auto; max-height: 250px; padding: 10px 12px; overflow-y: auto; background: #f8fbfc; border-bottom: 1px solid #dfe7eb; }
.contact-search-title { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; color: #53636d; font-size: 11px; }
.contact-search-title span { color: #87949c; }
.contact-search-card { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; gap: 8px; padding: 10px; align-items: center; background: #fff; border: 1px solid #dfe7eb; border-radius: 6px; }
.contact-search-card + .contact-search-card { margin-top: 8px; }
.contact-search-card .platform-logo { margin: 0; }
.contact-search-copy { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.contact-search-copy strong,.contact-search-copy span,.contact-search-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.contact-search-copy strong { color: #31424c; font-size: 13px; }
.contact-search-copy span,.contact-search-copy small { color: #7e8c95; font-size: 10px; }
.contact-search-copy .contact-unavailable { color: #c25b4e; white-space: normal; }
.contact-search-results .el-alert { margin-bottom: 8px; padding: 6px 9px; }
.conversation-list { flex: 1; overflow-y: auto; }
.conversation-item {
  display: flex;
  width: 100%;
  min-height: 86px;
  padding: 13px 14px;
  color: inherit;
  text-align: left;
  background: #fff;
  border: 0;
  border-bottom: 1px solid #edf0f2;
  cursor: pointer;
}
.conversation-item:hover { background: #f8fafb; }
.conversation-item.active { background: #eef6fa; box-shadow: inset 3px 0 0 #1677a5; }
.platform-logo { display: flex; flex: 0 0 26px; width: 26px; height: 26px; margin: 8px 8px 0 0; align-items: center; justify-content: center; background: #fff; border: 1px solid #e7ebee; border-radius: 8px; box-shadow: 0 1px 2px rgba(31, 45, 61, .06); }
.platform-logo.platform-shopee { background: #fff5f2; border-color: #ffd9cf; }
.platform-logo.platform-tiktok { background: #fff; border-color: #dfe4e7; }
.platform-logo img { display: block; width: 18px; height: 18px; }
.avatar { display: flex; flex: 0 0 42px; width: 42px; height: 42px; align-items: center; justify-content: center; overflow: hidden; color: #fff; background: #637b88; border-radius: 50%; font-weight: 600; }
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.conversation-copy { display: block; min-width: 0; flex: 1; margin-left: 11px; }
.conversation-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.conversation-line strong { overflow: hidden; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.conversation-title-meta { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; }
.history-refunds { display: grid; gap: 7px; margin-top: 10px; padding: 10px; border-radius: 8px; color: #8b5b16; background: #fff7e8; }.history-refunds > div { display: flex; align-items: center; gap: 8px; font-size: 12px; }.history-refunds small { color: #8b6f47; }.tracking-detail > p { display: flex; gap: 12px; padding: 10px; border-radius: 8px; background: #f5f7f8; }.tracking-detail .el-timeline-item__content { display: grid; gap: 4px; }.tracking-detail .el-timeline-item__content small { color: #8a959d; }
.message-image-save { display: inline-block; margin-top: 7px; color: #1680a5; font-size: 12px; }
.conversation-line time { flex: 0 0 auto; color: #8a959d; font-size: 11px; }
.conversation-line.secondary { margin-top: 7px; color: #697680; font-size: 12px; }
.conversation-line.secondary > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.conversation-copy small { display: block; margin-top: 6px; color: #9aa3aa; font-size: 10px; }
.conversation-customer-tags, .header-customer-tags { display: flex; min-width: 0; gap: 4px; margin-top: 5px; overflow: hidden; white-space: nowrap; }
.conversation-customer-tags b, .header-customer-tags b, .profile-auto-tags b { flex: 0 0 auto; padding: 2px 7px; color: #28776f; background: #e4f4f1; border-radius: 999px; font-size: 9px; font-weight: 600; }
.conversation-customer-tags b.danger, .header-customer-tags b.danger, .profile-auto-tags b.danger { color: #b33842; background: #ffe8ea; }
.conversation-customer-tags b.vip, .header-customer-tags b.vip, .profile-auto-tags b.vip { color: #8a5b00; background: #fff0c8; }
.header-customer-tags { margin-top: 2px; }
.conversation-pagination { padding: 8px 4px; overflow: hidden; text-align: center; border-top: 1px solid #e8ecef; }

.message-header,
.assistant-header { display: flex; align-items: center; justify-content: space-between; min-height: 66px; padding: 0 18px; background: #fff; border-bottom: 1px solid #e2e7ea; }
.message-header > div,
.assistant-header > div { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.message-header strong,
.assistant-header strong { font-size: 15px; }
.message-header span,
.assistant-header span { color: #7a8791; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.message-header-actions { display: flex; flex-direction: row !important; align-items: center; gap: 8px !important; }
.message-body { flex: 1; overflow-y: auto; padding: 20px; }
.message-row { display: flex; margin-bottom: 14px; }
.message-row.outbound { justify-content: flex-end; }
.message-operator { display: flex; flex: 0 0 44px; flex-direction: column; align-items: center; gap: 3px; margin-left: 8px; color: #7d8992; font-size: 10px; }
.message-operator > img,
.message-operator > span { display: flex; width: 30px; height: 30px; align-items: center; justify-content: center; overflow: hidden; color: #fff; background: #4f8f78; border-radius: 50%; font-size: 12px; font-weight: 600; object-fit: cover; }
.message-operator small { max-width: 52px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.message-row.notification { justify-content: center; margin: 8px 0 14px; }
.message-row.quote-highlight .message-bubble { border-color: #ee8b70; box-shadow: 0 0 0 2px rgba(238, 77, 45, .12); }
.system-notification { display: inline-flex; max-width: 82%; align-items: center; gap: 6px; padding: 5px 10px; color: #7b8790; font-size: 11px; line-height: 18px; text-align: center; background: #e9edef; border-radius: 12px; }
.system-notification i { color: #94a0a8; }
.system-notification time { color: #9ba5ac; font-size: 10px; white-space: nowrap; }
.message-bubble { width: 72%; max-width: 620px; padding: 10px 12px 7px; background: #fff; border: 1px solid #dfe5e8; border-radius: 6px; }
.outbound .message-bubble { background: #e6f3ed; border-color: #c9e3d6; }
.message-quoted-card { display: flex; flex-direction: column; gap: 3px; margin-bottom: 8px; padding: 7px 9px; color: #65727b; background: rgba(235, 239, 242, .85); border-left: 3px solid #9aa8b1; border-radius: 3px; cursor: pointer; }
.message-quoted-card:hover { background: #e8edf0; }
.message-quoted-card strong { color: #596872; font-size: 10px; }
.message-quoted-card span { overflow: hidden; font-size: 11px; line-height: 17px; text-overflow: ellipsis; white-space: nowrap; }
.message-text { color: #27343c; font-size: 13px; line-height: 21px; white-space: pre-wrap; word-break: break-word; }
.message-placeholder { color: #75828c; font-size: 12px; }
.message-translation-actions { height: 22px; margin-top: 2px; }
.message-translation-actions .el-button { padding: 2px 0; color: #4f86a7; font-size: 10px; }
.message-chinese-translation { display: flex; flex-direction: column; gap: 4px; margin-top: 5px; padding: 8px 9px; color: #40515c; background: #f3f8fb; border-left: 3px solid #83b6d0; border-radius: 3px; }
.message-chinese-translation strong { color: #4b7b95; font-size: 10px; }
.message-chinese-translation span { font-size: 12px; line-height: 19px; white-space: pre-wrap; word-break: break-word; }
.message-bubble-footer { display: flex; min-height: 22px; align-items: flex-end; justify-content: space-between; gap: 10px; margin-top: 3px; }
.message-bubble-footer .message-quote-button { padding: 3px 7px; color: #53616b; font-size: 11px; background: rgba(255, 255, 255, .72); border: 1px solid #d6dde2; border-radius: 10px; }
.message-bubble-footer .message-quote-button:hover { color: #ee4d2d; background: #fff7f5; border-color: #f4b5a7; }
.message-bubble time { display: block; margin-left: auto; color: #929ca4; font-size: 10px; text-align: right; }
.rich-message { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.message-rich-image { flex: 0 0 auto; width: auto; max-width: 180px; height: auto; max-height: 150px; border-radius: 5px; cursor: zoom-in; }
.message-rich-image ::v-deep .el-image__inner { width: auto; max-width: 180px; height: auto; max-height: 150px; object-fit: contain; }
.rich-message.video-message { align-items: flex-start; flex-direction: column; }
.rich-message > video { display: block; width: 100%; max-width: 420px; max-height: 320px; background: #111; border-radius: 6px; }
.rich-message-copy { display: flex; min-width: 0; flex-direction: column; gap: 4px; }
.rich-message-copy strong { font-size: 13px; word-break: break-word; }
.rich-message-copy .product-price { color: #d45b38; font-size: 14px; }
.rich-message-copy span { color: #6f7c85; font-size: 11px; }
.rich-message-copy a { color: #1677a5; font-size: 12px; text-decoration: none; }

.composer { padding: 12px 14px; background: #fff; border-top: 1px solid #e2e7ea; }
.composer-quoted-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; padding: 8px 10px; color: #5e6d76; background: #f3f6f8; border-left: 3px solid #ee7658; border-radius: 4px; }
.composer-quoted-card > div { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.composer-quoted-card strong { color: #495963; font-size: 11px; }
.composer-quoted-card span { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.composer-quoted-card .el-button { flex: 0 0 auto; padding: 4px; color: #89949b; }
.chat-media-input { display: none; }
.composer-media-preview { display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; gap: 9px; margin-top: 9px; padding: 9px; align-items: center; background: #f7f9fa; border: 1px solid #dfe5e8; border-radius: 6px; }
.composer-media-preview > .el-image { width: 58px; height: 58px; overflow: hidden; border-radius: 5px; cursor: zoom-in; }
.composer-media-preview.video-preview > video { display: block; width: 58px; height: 58px; object-fit: cover; background: #182028; border-radius: 5px; }
.composer-media-copy { display: flex; min-width: 0; flex-direction: column; gap: 5px; }
.composer-media-copy strong { overflow: hidden; color: #42515a; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.composer-media-copy span { color: #88949b; font-size: 10px; }
.composer-media-actions { display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
.composer-media-actions .el-button { margin: 0; }
.video-library-toolbar { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; margin-bottom: 12px; }
.video-library-progress { display: grid; grid-template-columns: 1fr auto; gap: 7px 12px; margin: 0 0 12px; padding: 10px 12px; color: #62737e; background: #f5f8f9; border-radius: 6px; font-size: 12px; }
.video-library-progress b { color: #0f766e; }
.video-library-progress .el-progress { grid-column: 1 / -1; }
.video-library-list { min-height: 180px; max-height: 520px; margin-top: 12px; overflow-y: auto; }
.video-library-card { display: grid; grid-template-columns: 150px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 11px 0; border-bottom: 1px solid #e6ebee; }
.video-library-card > video { width: 150px; height: 92px; object-fit: cover; background: #111; border-radius: 6px; }
.video-library-card > div:nth-child(2) { display: flex; min-width: 0; flex-direction: column; gap: 6px; }
.video-library-card strong { overflow: hidden; color: #35444e; text-overflow: ellipsis; white-space: nowrap; }
.video-library-card span,.video-library-card small { color: #85929b; font-size: 11px; }
.video-library-actions { display: flex; flex-direction: column; gap: 6px; }
.video-library-actions .el-button + .el-button { margin-left: 0; }
.composer-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 9px; }
.composer-footer span { color: #8a959d; font-size: 11px; }
.composer-tools { display: flex; min-width: 0; align-items: center; gap: 7px; }
.translation-tools { display: flex; min-width: 0; align-items: center; gap: 7px; }
.translation-tools .language-select { width: 106px; }
.emoji-picker { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; }
.emoji-picker button { display: flex; width: 32px; height: 32px; padding: 0; align-items: center; justify-content: center; font-size: 20px; background: transparent; border: 0; border-radius: 4px; cursor: pointer; }
.emoji-picker button:hover { background: #eef3f6; }
.emoji-tabs .el-tabs__content { min-height: 150px; }
.shopee-sticker-picker { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; min-height: 150px; max-height: 280px; overflow-y: auto; }
.shopee-sticker-picker button { position: relative; display: flex; width: 58px; height: 58px; padding: 3px; align-items: center; justify-content: center; background: #f7f9fa; border: 1px solid transparent; border-radius: 7px; cursor: pointer; }
.shopee-sticker-picker button:hover { border-color: #f5a078; background: #fff7f2; }
.shopee-sticker-picker button:disabled { cursor: wait; opacity: .65; }
.shopee-sticker-picker img { max-width: 50px; max-height: 50px; object-fit: contain; }
.shopee-sticker-picker i { position: absolute; color: #ee4d2d; font-size: 18px; }
.sticker-empty { grid-column: 1 / -1; align-self: center; color: #98a2aa; text-align: center; }
.voucher-picker { min-height: 100px; max-height: 330px; overflow-y: auto; }
.voucher-picker-header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; padding: 0 2px 8px; background: #fff; }
.voucher-picker-actions { display: inline-flex; align-items: center; gap: 10px; }
.voucher-picker-actions .el-button + .el-button { margin-left: 0; }
.voucher-picker > button { display: flex; width: 100%; padding: 9px 10px; align-items: center; justify-content: space-between; color: #48545d; background: #fff9f4; border: 1px solid #ffe0cc; border-radius: 6px; cursor: pointer; text-align: left; }
.voucher-picker > button + button { margin-top: 7px; }
.voucher-picker > button:hover { color: #ee4d2d; border-color: #f5a078; }
.voucher-picker > button span { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.voucher-picker > button b { color: #d84a25; font-size: 13px; }
.voucher-picker > button small { overflow: hidden; color: #8a959d; text-overflow: ellipsis; white-space: nowrap; }
.voucher-picker p { margin: 9px 2px 0; color: #98a2aa; font-size: 11px; }
.voucher-empty { display: block; padding: 24px 0; color: #98a2aa; text-align: center; }
.voucher-form { margin-top: 14px; }
.voucher-form .el-input-number { width: 100%; }
.voucher-form-tip { margin-top: 4px; color: #8a959d; font-size: 11px; line-height: 17px; }
.voucher-context-card { display: grid; grid-template-columns: 110px 1fr; gap: 8px 12px; min-height: 88px; margin-bottom: 12px; padding: 12px 14px; color: #4b5962; background: #f6f8fa; border: 1px solid #e2e7ea; border-radius: 6px; }
.voucher-context-card > div { display: contents; }
.voucher-context-card span { color: #87939c; font-size: 12px; }
.voucher-context-card strong { font-size: 12px; font-weight: 600; }
.product-picker-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.product-picker-header > div { display: flex; align-items: baseline; gap: 8px; }
.product-picker-header strong { color: #3d4a53; font-size: 14px; }
.product-picker-header span { color: #98a2aa; font-size: 11px; }
.product-picker-list { min-height: 90px; max-height: 390px; margin-top: 10px; overflow-y: auto; }
.product-picker-card { display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; gap: 10px; padding: 9px; align-items: center; border: 1px solid #e3e8eb; border-radius: 7px; }
.product-picker-card + .product-picker-card { margin-top: 8px; }
.product-picker-card > .el-image,.product-image-placeholder { display: flex; width: 58px; height: 58px; align-items: center; justify-content: center; color: #a7b0b6; background: #f2f5f7; border-radius: 5px; }
.product-picker-copy { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.product-picker-copy strong { overflow: hidden; color: #3f4d56; font-size: 12px; line-height: 17px; text-overflow: ellipsis; white-space: nowrap; }
.product-picker-copy span,.product-picker-copy small { overflow: hidden; color: #7d8991; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.product-picker-copy .product-unavailable { color: #d26a5a; white-space: normal; }
.product-picker-actions { display: flex; flex-direction: column; align-items: stretch; gap: 7px; }
.product-picker-actions a { color: #1677a5; font-size: 11px; text-align: center; text-decoration: none; }
.product-picker-empty { display: block; padding: 28px 0; color: #98a2aa; text-align: center; }
.product-picker > p { margin: 9px 2px 0; color: #98a2aa; font-size: 11px; line-height: 16px; }

.assistant-header { background: #fafbfc; }
.assistant-header .el-button { width: 32px; height: 32px; padding: 0; }
.mode-notice { display: flex; gap: 12px; margin: 18px; padding: 14px; color: #52616b; background: #fff; border: 1px solid #dfe5e8; border-radius: 6px; }
.mode-notice i { color: #1677a5; font-size: 20px; }
.mode-notice div { display: flex; flex-direction: column; gap: 5px; }
.mode-notice span { color: #78848d; font-size: 12px; line-height: 18px; }
.suggestion-content { flex: 1; overflow-y: auto; padding: 16px; }
.suggestion-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; color: #73808a; font-size: 11px; }
.manual-confirmation-alert { display: flex; gap: 9px; margin-bottom: 10px; padding: 10px; color: #a13d37; background: #fff2f0; border: 1px solid #ffccc7; border-radius: 5px; }
.manual-confirmation-alert > i { margin-top: 2px; font-size: 17px; }
.manual-confirmation-alert div { display: flex; flex-direction: column; gap: 3px; }
.manual-confirmation-alert strong { font-size: 12px; }
.manual-confirmation-alert span { font-size: 11px; line-height: 17px; }
.context-badges { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
.context-badges span { padding: 3px 7px; color: #5f6f7a; font-size: 10px; background: #f1f4f6; border-radius: 10px; }
.suggestion-translation-tools { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.suggestion-translation-tools span { color: #8a959d; font-size: 10px; line-height: 15px; }
.suggestion-chinese-translation { margin-top: 8px; padding: 10px; background: #f4f9ff; border: 1px solid #d8e9fb; border-radius: 5px; }
.suggestion-chinese-translation strong { color: #306b96; font-size: 11px; }
.suggestion-chinese-translation p { margin: 6px 0 0; color: #33434e; font-size: 12px; line-height: 19px; white-space: pre-wrap; word-break: break-word; }
.risk-reason { margin: 10px 0 0; padding: 9px 10px; color: #9f3d38; font-size: 11px; line-height: 17px; background: #fff4f3; border-left: 3px solid #cf5a54; }
.usage-line { display: flex; justify-content: space-between; margin-top: 9px; color: #8a959d; font-size: 10px; }
.suggestion-actions { display: grid; grid-template-columns: 90px 1fr; gap: 10px; margin-top: 15px; }
.suggestion-actions .el-button { margin: 0; }
.feedback-section { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; margin-top: 22px; padding-top: 17px; border-top: 1px solid #e0e5e8; }
.feedback-section strong { font-size: 13px; }
.feedback-section .el-input { width: 100%; }

.panel-empty,
.select-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; min-height: 240px; color: #929ca4; font-size: 12px; text-align: center; }
.panel-empty i,
.select-placeholder i { color: #b4bec5; font-size: 38px; }
.panel-empty.compact { min-height: 100%; }
.assistant-empty { flex: 1; padding: 20px; }
.select-placeholder { flex: 1; }
.select-placeholder strong { color: #596872; font-size: 15px; }

.config-form .el-select,
.provider-form .el-select { width: 100%; }
.config-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.config-grid.three { grid-template-columns: repeat(3, 1fr); }
.provider-compatibility-alert { margin-bottom: 14px; }
.field-help { margin: 8px 0 0; color: #7c8992; font-size: 11px; line-height: 18px; }
.provider-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.provider-toolbar span { color: #7c8992; font-size: 11px; }
.knowledge-toolbar { display: grid; grid-template-columns: 180px minmax(150px, 1fr) auto auto; gap: 8px; margin-bottom: 12px; }
.human-memory-alert { margin-bottom: 12px; }
.human-memory-toolbar { display: grid; grid-template-columns: 170px 120px 110px auto auto; gap: 8px; margin-bottom: 12px; }
.memory-copy { display: -webkit-box; overflow: hidden; color: #40505a; font-size: 11px; line-height: 18px; word-break: break-word; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.memory-meta { display: flex; flex-direction: column; gap: 3px; color: #5e6b74; font-size: 11px; }
.memory-meta small { color: #929ca4; font-size: 10px; }
.human-memory-pagination { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; color: #78858e; font-size: 11px; }
.human-memory-review-alert { margin-bottom: 14px; }
.danger-text { color: #e5484d; }
.stats-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; color: #7b8794; font-size: 12px; }
.quality-alert { margin-bottom: 14px; }
.reply-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; min-height: 170px; }
.reply-stats > div { display: flex; align-items: center; justify-content: center; flex-direction: column; min-height: 80px; background: #f7f9fa; border: 1px solid #e4e9ec; border-radius: 6px; }
.reply-stats span { color: #73808a; font-size: 12px; }
.reply-stats strong { margin-top: 8px; color: #263238; font-size: 24px; }
.reply-stats small { margin-top: 4px; color: #929ca4; font-size: 10px; }
.customer-profile { max-height: 70vh; overflow-y: auto; padding-right: 4px; }
.profile-risk-header { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 16px; background: #f7f9fa; border: 1px solid #e2e7ea; border-radius: 6px; }
.profile-risk-header > div:first-child { display: flex; align-items: baseline; gap: 10px; color: #73808a; font-size: 12px; }
.profile-risk-header strong { font-size: 21px; }
.risk-low { color: #2f855a; }
.risk-medium { color: #d48806; }
.risk-high { color: #d14343; }
.risk-tags { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.profile-auto-tags { display: flex; align-items: center; gap: 12px; margin: 12px 0; padding: 10px 12px; color: #73808a; background: #fff; border: 1px solid #e2e7ea; border-radius: 6px; font-size: 11px; }
.profile-auto-tags > div { display: flex; flex-wrap: wrap; gap: 6px; }
.profile-metrics { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin: 12px 0; }
.profile-metrics > div { display: flex; align-items: center; justify-content: center; flex-direction: column; min-height: 74px; background: #fff; border: 1px solid #e2e7ea; border-radius: 5px; }
.profile-metrics span { color: #73808a; font-size: 11px; }
.profile-metrics strong { margin-top: 5px; color: #263238; font-size: 20px; }
.profile-metrics small { color: #9a5b00; font-size: 10px; }
.profile-section { margin-top: 14px; padding: 14px; border: 1px solid #e2e7ea; border-radius: 6px; }
.profile-section h4 { margin: 0 0 11px; color: #34434e; font-size: 14px; }
.section-heading-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.section-heading-row > span { color: #8a959d; font-size: 10px; }
.profile-alerts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.profile-alert { display: flex; gap: 9px; padding: 10px; background: #fff8e8; border-left: 3px solid #d99a16; border-radius: 4px; }
.profile-alert.high { color: #9f3434; background: #fff2f0; border-left-color: #d14343; }
.profile-alert > i { margin-top: 2px; }
.profile-alert > div { display: flex; flex-direction: column; gap: 3px; }
.profile-alert strong { font-size: 12px; }
.profile-alert span { color: #6f7c85; font-size: 11px; line-height: 17px; }
.note-compose { display: grid; grid-template-columns: 140px minmax(0, 1fr) auto; align-items: end; gap: 10px; }
.customer-note-list { margin-top: 12px; }
.customer-note-item { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: 9px; padding: 9px 0; border-top: 1px solid #edf0f2; }
.customer-note-item > div { display: flex; min-width: 0; flex-direction: column; gap: 4px; }
.customer-note-item span { color: #45545f; font-size: 12px; line-height: 18px; white-space: pre-wrap; word-break: break-word; }
.customer-note-item small { color: #929ca4; font-size: 10px; }
.profile-order-item { display: grid; grid-template-columns: minmax(180px, 1fr) 150px auto; align-items: center; gap: 10px; padding: 9px 0; border-top: 1px solid #edf0f2; }
.profile-order-item > div { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.profile-order-item strong { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.profile-order-item span { color: #75828c; font-size: 11px; }
.profile-empty { padding: 22px 0; color: #9aa3aa; font-size: 12px; text-align: center; }
.model-empty { display: flex; min-height: 190px; align-items: center; justify-content: center; flex-direction: column; gap: 10px; color: #7c8992; text-align: center; }
.model-empty i { color: #9aa8b2; font-size: 34px; }
.model-empty strong { color: #33434d; font-size: 15px; }

.order-history { max-height: 65vh; overflow-y: auto; padding-right: 4px; }
.history-order-card { margin-bottom: 12px; overflow: hidden; border: 1px solid #dfe5e8; border-radius: 6px; background: #fff; }
.history-order-card > header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 13px; background: #f7f9fa; border-bottom: 1px solid #e7ebee; }
.history-order-card > header > div:first-child { display: flex; min-width: 0; flex-direction: column; gap: 4px; }
.history-order-card > header strong { font-size: 13px; word-break: break-all; }
.history-order-card > header time { color: #849099; font-size: 11px; }
.order-summary { display: flex; flex: 0 0 auto; align-items: center; gap: 9px; }
.order-summary b { color: #d45b38; font-size: 14px; }
.history-order-item { display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; align-items: center; gap: 11px; padding: 11px 13px; border-bottom: 1px solid #eef1f3; }
.order-item-image { display: flex; width: 58px; height: 58px; align-items: center; justify-content: center; overflow: hidden; background: #f3f5f6; border-radius: 5px; }
.order-item-image img { width: 100%; height: 100%; object-fit: cover; }
.order-item-copy { display: flex; min-width: 0; flex-direction: column; gap: 4px; }
.order-item-copy a, .order-item-copy strong { overflow: hidden; color: #25313a; font-size: 13px; font-weight: 600; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; }
.order-item-copy a:hover { color: #1677a5; }
.order-item-copy span { color: #7c8992; font-size: 11px; }
.order-item-price { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; font-size: 12px; }
.order-item-price small { color: #89949c; }
.history-order-card > footer { display: flex; flex-wrap: wrap; gap: 16px; padding: 8px 13px; color: #74818a; font-size: 11px; background: #fbfcfc; }
.order-empty { min-height: 260px !important; }

/deep/ .agent-config-dialog { max-width: calc(100vw - 32px); border-radius: 6px; }
/deep/ .el-textarea__inner { line-height: 20px; }

@media (max-width: 1280px) {
  .chat-workbench { grid-template-columns: 280px minmax(380px, 1fr) 320px; }
}

@media (max-width: 980px) {
  .chat-workbench { grid-template-columns: 260px minmax(0, 1fr); }
  .assistant-panel { display: none; }
}

@media (max-width: 720px) {
  .chat-page { padding: 10px; }
  .page-toolbar { align-items: flex-start; gap: 10px; }
  .toolbar-actions { flex-direction: column; }
  .chat-workbench { display: block; height: auto; min-height: 0; overflow: visible; }
  .conversation-panel { min-height: 420px; border-right: 0; }
  .message-panel { min-height: 640px; border-top: 1px solid #e2e7ea; }
  .message-bubble { max-width: 88%; }
  .composer-footer { align-items: flex-end; }
  .composer-tools { align-items: flex-start; flex-direction: column; }
  .config-grid,
  .config-grid.three { grid-template-columns: 1fr; gap: 0; }
  .knowledge-toolbar,
  .human-memory-toolbar,
  .reply-stats { grid-template-columns: 1fr; }
  .profile-metrics { grid-template-columns: repeat(2, 1fr); }
  .profile-alerts,
  .note-compose,
  .profile-order-item { grid-template-columns: 1fr; }
}
</style>
