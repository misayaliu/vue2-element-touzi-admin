import { resolveRouteTitle } from '@/utils/routeTitle'

const groups = [
  { title: '首页', keys: ['workspace', 'announcements'] },
  { title: '订单与仓配', keys: ['FULFILLMENT', 'SHIPPED_ORDERS', 'partner-warehouse-work', 'warehouse-stockroom', 'warehouse-business', 'warehouse-announcements', 'warehouse-market', 'INVENTORY', 'warehouseInbound', 'PACKING', 'EAP'] },
  { title: '运营与分析', keys: ['TODO', 'CHAT', 'SALES', 'PROFIT', 'ANALYZE', 'ATTRIBUTION'] },
  { title: '系统配置', keys: ['SETTINGS', 'shopAuthorization', 'MEMBERS'] },
  { title: '平台管理', keys: ['platform', 'platform-monitor', 'SAAS', 'warehouse-applications', 'platform-ads', 'workspace-content', 'COMMISSION', 'taskRunList'] },
  { title: 'EV.HOME 内部工具', keys: ['VEHICLE', 'MARKET_SALES'] }
]
const icons = {
  workspace: 'el-icon-s-home', announcements: 'el-icon-bell', 'workspace-content': 'el-icon-notebook-2',
  FULFILLMENT: 'el-icon-s-order', SHIPPED_ORDERS: 'el-icon-truck', PACKING: 'el-icon-box',
  EAP: 'el-icon-tickets', INVENTORY: 'el-icon-files', CHAT: 'el-icon-chat-dot-round',
  TODO: 'el-icon-document-checked', SALES: 'el-icon-data-line', PROFIT: 'el-icon-pie-chart',
  MARKET_SALES: 'el-icon-data-analysis', VEHICLE: 'el-icon-truck', COMMISSION: 'el-icon-wallet', SETTINGS: 'el-icon-setting',
  SAAS: 'el-icon-lock', shopAuthorization: 'el-icon-link', taskRunList: 'el-icon-monitor', MEMBERS: 'el-icon-user',
  platform: 'el-icon-s-home', 'platform-monitor': 'el-icon-odometer', 'warehouse-applications': 'el-icon-document-checked', 'platform-ads': 'el-icon-picture-outline',
  ANALYZE: 'el-icon-collection-tag', ATTRIBUTION: 'el-icon-data-analysis', warehouseInbound: 'el-icon-s-management',
  'partner-warehouse-work': 'el-icon-s-operation',
  'warehouse-business': 'el-icon-data-line', 'warehouse-announcements': 'el-icon-bell', 'warehouse-market': 'el-icon-map-location'
}

function appendPath(parent, child) {
  return child.startsWith('/') ? child : parent.replace(/\/$/, '') + '/' + child
}

export function workspaceNavigation(vm, routes) {
  const entries = []
  for (const root of routes) {
    if (root.hidden) continue
    for (const section of root.children || []) {
      if (section.hidden) continue
      const sectionPath = appendPath(root.path, section.path)
      const visible = (section.children || [section]).filter(route => !route.hidden && route.meta && route.meta.title)
      for (const route of visible) {
        const key = ['taskRunList', 'shopAuthorization', 'warehouseInbound'].includes(route.name) ? route.name : section.path
        entries.push({ key, name: route.name, title: resolveRouteTitle(vm, route), icon: icons[key] || 'el-icon-menu',
          path: route === section ? sectionPath : appendPath(sectionPath, route.path),
          isChat: key === 'CHAT' })
      }
    }
  }
  const known = new Set(groups.flatMap(group => group.keys))
  return [...groups.map(group => ({ title: group.title,
    items: group.keys.flatMap(key => entries.filter(item => item.key === key)) })),
  { title: '其他工具', items: entries.filter(item => !known.has(item.key)) }]
    .filter(group => group.items.length)
}
