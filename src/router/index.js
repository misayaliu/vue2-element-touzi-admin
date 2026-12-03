import Vue from 'vue'
import Router from 'vue-router'
import { Layout,Content }  from "../layout"; // 页面整体布局
import { topRouterMap } from "./topRouter";

process.env.NODE_ENV === "development" ? Vue.use(Router) : Vue.use(Router);

function filterTopRouterMap(name){
	let router = topRouterMap.find((item) => {
		return item.parentName === name;
	});
	return router.data; // arr
}

/**
 * 1、roles:后台返回的权限结构;
 *
 */
//手动跳转的页面白名单
const whiteList = [
	'/'
];
/**
 * path:''与path:'*'的区别：
 * 1、path:'*', 会匹配所有路径
 * 2、path:''，也是会匹配到路由
 *
 */
//默认不需要权限的页面
export const constantRouterMap = [
	{ path: '/', name: 'officialHome', meta: { title: '联程 · Bayline Partner' }, component: () => import('@/page/officialHome.vue'), hidden: true },
	{ path: '/login',name: 'login',component:() => import('@/page/login'),hidden: true},
	{ path: '/register', name: 'registerSeller', component: () => import('@/page/onboarding.vue'), props: { mode: 'seller' }, hidden: true },
	{ path: '/warehouse-apply', name: 'applyWarehouse', component: () => import('@/page/onboarding.vue'), props: { mode: 'warehouse' }, hidden: true },
	{ path: '/warehouse-application-status', name: 'warehouseApplicationStatus', component: () => import('@/page/onboarding.vue'), props: { mode: 'status' }, hidden: true },
	{ path: '/404', component: () => import('@/page/errorPage/404'), hidden: true },
	{ path: '/401', component: () => import('@/page/errorPage/401'), hidden: true },
	// {
	// 	path: '/index',
	// 	name: 'index',
	// 	component:Layout,
	// 	meta:{
	// 		title:'首页',
	// 	  icon: 'icondashboard',
	// 	},
	// 	noDropdown:true,
	// 	children:[
	// 		{
	// 			path:'index',
	// 			meta:{
	// 				title:'首页',
	// 				icon:'icondashboard',
	// 			  routerType:'leftmenu'
	// 			},
	//       component: () => import('@/page/index/index'),
	// 		}
	// 	]
	// }
]

//注册路由
export default new Router({
	mode:'history', // 默认为'hash'模式
	base: '/', // 添加跟目录,对应服务器部署子目录
	routes: constantRouterMap
})

//异步路由（需要权限的页面）
export const asyncRouterMap = [

	{
		path:'/infoManage',
		name: 'infoManage',
		meta: {
			title:'发货',
			icon: 'iconecharts',
		},
		component:Layout,
		children:[
			{
				path: 'platform',
				name: 'platformHome',
				meta: { title: '平台工作台', roles: ['platform-workspace'], platformWorkspace: true },
				component: () => import('@/page/infoManage/platformOverview.vue')
			},
			{
				path: 'platform-monitor',
				name: 'platformMonitor',
				meta: { title: '系统监控', roles: ['platform-workspace'], platformWorkspace: true },
				component: () => import('@/page/infoManage/platformMonitor.vue')
			},
			{
				path: 'workspace',
				name: 'workspaceHome',
				meta: { title: '工作台' },
				component: () => import('@/page/infoManage/workspaceAccess.vue')
			},
			{
				path: 'announcements',
				name: 'announcements',
				meta: { title: '公告中心' },
				component: () => import('@/page/infoManage/announcementCenter.vue')
			},
			{
				path: 'warehouse-market',
				name: 'warehouseMarket',
				meta: { title: '找合作仓', excludeRoles: ['warehouse-network','warehouse-staff'] },
				component: () => import('@/page/infoManage/warehouseNetworkCenter.vue')
			},
			{
				path: 'warehouse-announcements',
				name: 'warehouseAnnouncementsAdmin',
				meta: { title: '仓库公告管理', roles: ['warehouse-network-manager'] },
				component: () => import('@/page/infoManage/workspaceContent.vue'),
				props: { warehouse: true }
			},
			{
				path: 'warehouse-business',
				name: 'warehouseBusiness',
				meta: { title: '仓库经营', roles: ['warehouse-network-manager'] },
				component: () => import('@/page/infoManage/warehouseNetworkCenter.vue'),
				props: { operator: true }
			},
			{
				path: 'partner-warehouse-work',
				name: 'partnerWarehouseWork',
				meta: { title: '客户订单作业', roles: ['warehouse-network'] },
				component: () => import('@/page/infoManage/partnerWarehouseWork.vue')
			},
			{
				path: 'warehouse-stockroom',
				name: 'warehouseStockroom',
				meta: { title: '仓库库存', roles: ['warehouse-network-manager'] },
				component: () => import('@/page/infoManage/warehouseStockroom.vue')
			},
			{
				path:'CHAT',
				name:'chatAssistant',
				meta: {
					feature: 'CHAT',
					title:'智能客服',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"chatAssistant","title":"智能客服"}
					]
				},
				component:Content,
				children:filterTopRouterMap('CHAT')
			},
			{
				path:'EAP',
				name:'orderManage',
				meta: {
					feature: 'ORDERS',
					title:'订单认领',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"signList","title":"订单认领"}
					]
				},
				component:Content,
				children:filterTopRouterMap('EAP')
			},
			{
				path:'SALES',
				name:'salesStatistics',
				meta: {
					feature: 'SALES',
					title:'销量统计',
					icon: 'iconecharts',
					routerType:'leftmenu',
					titleList:[
						{"path":"salesStatistics","title":"销量统计"}
					]
				},
				component:Content,
				children:filterTopRouterMap('SALES')
			},
			{
				path:'PROFIT',
				name:'profitDashboardManage',
				meta: {
					feature: 'PROFIT',
					title:'利润分析',
					icon: 'iconecharts',
					routerType:'leftmenu',
					titleList:[
						{"path":"profitDashboard","title":"利润分析"}
					]
				},
				component:Content,
				children:filterTopRouterMap('PROFIT')
			},
			{
				path:'MARKET_SALES',
				name:'vehicleMarketSales',
				meta: {
					feature: 'MARKET_SALES',
					roles: ['internal-staff'],
					title:'汽车市场销量',
					icon:'iconecharts',
					routerType:'leftmenu',
					titleList:[
						{"path":"vehicleMarketSales","title":"汽车市场销量"}
					]
				},
				component:Content,
				children:filterTopRouterMap('MARKET_SALES')
			},
			{
				path:'TODO',
				name:'todoManage',
				meta: {
					feature: 'TODO',
					title:'待办事项',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"todoList","title":"待办事项"}
					]
				},
				component:Content,
				children:filterTopRouterMap('TODO')
			},
			{
				path:'FULFILLMENT',
				name:'pendingOrdersManage',
				meta: {
					title:'待处理订单', feature:'PACKING', excludeRoles:['warehouse-staff'], icon:'iconinfo', routerType:'leftmenu',
					titleList:[{path:'marketplaceFulfillment',title:'待处理订单'}]
				},
				component:Content,
				children:filterTopRouterMap('FULFILLMENT')
			},
			{
				path:'SHIPPED_ORDERS',
				name:'shippedOrdersManage',
				meta: {
					title:'已发货订单', feature:'PACKING', excludeRoles:['warehouse-staff'], icon:'iconinfo', routerType:'leftmenu',
					titleList:[{path:'shippedOrders',title:'已发货订单'}]
				},
				component:Content,
				children:filterTopRouterMap('SHIPPED_ORDERS')
			},
			{
				path:'PACKING',
				name:'jdPackingManage',
				meta: {
					feature: 'INTERNAL_PACKING',
					roles: ['internal-staff'],
					title:'我的待打包',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"jdPackingQueue","title":"我的待打包"}
					]
				},
				component:Content,
				children:filterTopRouterMap('PACKING')
			},
			{
				path:'INVENTORY',
				name:'warehouseInventoryManage',
				meta: {
					feature: 'INVENTORY',
					title:'采购与入库',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"warehouseInventory","title":"仓库库存"},
						{"path":"warehouseInbound","title":"入库申请"},
						{"path":"warehousePurchases","title":"采购单"}
					]
				},
				component:Content,
				children:filterTopRouterMap('INVENTORY')
			},
			{
				path:'VEHICLE',
				name:'vehicleVersionManage',
				meta: {
					feature: 'VEHICLE',
					roles: ['internal-staff'],
					title:'车辆版本管理',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"vehicleVersionManage","title":"车辆版本管理"}
					]
				},
				component:Content,
				children:filterTopRouterMap('VEHICLE')
			},
			{
				path:'CURRENCY',
				name:'exchangeRateCenter',
				meta: {
					feature: 'EXCHANGE_RATES',
					title:'汇率中心',
					icon: 'iconecharts',
					routerType:'leftmenu',
					titleList:[
						{"path":"exchangeRateCenter","title":"汇率中心"}
					]
				},
				component:Content,
				children:filterTopRouterMap('CURRENCY')
			},
			{
				path:'EXCEL',
				name:'excelFilterTool',
				meta: {
					feature: 'EXCEL',
					title:'Excel 关键词筛选',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"excelKeywordFilter","title":"Excel 关键词筛选"}
					]
				},
				component:Content,
				children:filterTopRouterMap('EXCEL')
			},
			{
				path:'SYSTEM',
				name:'stabilityManage',
				meta: {
					title:'系统管理',
					icon: 'iconecharts',
					routerType:'leftmenu',
					titleList:[
						{"path":"taskRunList","title":"任务运行记录"}
					]
				},
				component:Content,
				children:filterTopRouterMap('SYSTEM')
			},
			{
				path:'SETTINGS',
				name:'settingsManage',
				meta: {
					title:'配置中心',
					featureAny:['PROFIT','TODO','ORDERS','SYSTEM','INVENTORY'],
					excludeRoles:['warehouse-staff'],
					icon:'iconinfo',
					routerType:'leftmenu',
					titleList:[{"path":"settingsCenter","title":"配置中心"},{"path":"shopAuthorization","title":"店铺授权"}]
				},
				component:Content,
				children:filterTopRouterMap('SETTINGS')
			},
			{
				path:'MEMBERS',
				name:'tenantMembersManage',
				meta: { title:'成员管理', roles:['tenant-admin'], icon:'iconinfo', routerType:'leftmenu',
					titleList:[{path:'tenantMembers',title:'成员管理'}] },
				component:Content,
				children:filterTopRouterMap('MEMBERS')
			},
			{
				path:'OZON_SETTINGS',
				name:'ozonShopSettingsManage',
				hidden:true,
				meta: { title:'Ozon 店铺授权', feature:'SYSTEM', icon:'iconinfo', routerType:'leftmenu',
					titleList:[{path:'ozonShopSettings',title:'Ozon 店铺授权'}] },
				component:Content,
				children:filterTopRouterMap('OZON_SETTINGS')
			},
			{
				path:'COMMISSION',
				name:'commissionManage',
				meta: { title:'抽佣账单', roles:['platform-owner'], icon:'iconinfo', routerType:'leftmenu',
					titleList:[{path:'commissionCenter',title:'抽佣账单'}] },
				component:Content,
				children:filterTopRouterMap('COMMISSION')
			},
			{
				path:'SAAS',
				name:'saasAuthorizationManage',
				meta: {
					title:'租户管理',
					icon: 'iconinfo',
					roles: ['platform-admin'],
					routerType:'leftmenu',
					titleList:[{"path":"saasAuthorization","title":"租户管理"}]
				},
				component:Content,
				children:filterTopRouterMap('SAAS')
			},
			{
				path: 'workspace-content',
				name: 'workspaceContent',
				meta: { title: '平台公告', roles: ['platform-owner'], platformWorkspace: true },
				component: () => import('@/page/infoManage/workspaceContent.vue'),
				props: { fixedKind: 'ANNOUNCEMENT' }
			},
			{
				path: 'warehouse-applications',
				name: 'platformWarehouseApplications',
				meta: { title: '入驻申请', roles: ['platform-owner'], platformWorkspace: true },
				component: () => import('@/page/infoManage/platformWarehouseApplications.vue')
			},
			{
				path: 'platform-ads',
				name: 'platformAds',
				meta: { title: '广告栏管理', roles: ['platform-owner'], platformWorkspace: true },
				component: () => import('@/page/infoManage/workspaceContent.vue'),
				props: { fixedKind: 'PROMOTION' }
			},
			{
				path: 'platform-tenant-members',
				name: 'platformTenantMembers',
				hidden: true,
				meta: { title: '租户成员', roles: ['platform-owner'], platformWorkspace: true },
				component: () => import('@/page/infoManage/tenantMembers.vue')
			},
			{
				path:'ANALYZE',
				name:'businessAnalyze',
				meta: {
					feature: 'CUSTOMER_MARK',
					title:'客户标记',
					icon: 'iconinfo',
					routerType:'leftmenu',
					titleList:[
						{"path":"businessAnalyze","title":"客户标记"}
					]
				},
				component:Content,
				children:filterTopRouterMap('ANALYZE')
			},
			{
				path:'ATTRIBUTION',
				name:'productAttributionManage',
				meta: {
					feature: 'ANALYTICS',
					title:'商品归因分析',
					icon:'iconecharts',
					routerType:'leftmenu',
					titleList:[
						{"path":"productAttribution","title":"商品归因分析"}
					]
				},
				component:Content,
				children:filterTopRouterMap('ATTRIBUTION')
			},
			{
				path:'access',
				name:'workspaceAccess',
				hidden:true,
				redirect: { name: 'workspaceHome' }
			}

		]
	},

	{ path: '*', redirect: '/404', hidden: true }
];

/**
 *  路由设置要求：
 * 1、该路由有子菜单,可以设置多层嵌套路由children;如果没有子菜单,不需要设置children;通过item.children.length来判断路由的级数;
 * 2、登录成功后,定位到系统首页时,需要加载页面整体布局组件Layout并进行子路由定向加载;
 *
 * 按需加载路由组件的2种方法：
 * 1、component: () => import('@/page/login')
 * 2、component:resolve => require(['@/page/fundPosition'], resolve)
 *
 *
 *
 * 什么情况下，路由会定位到404页面?
 * 路由中redirect:'',不起作用？
 * 三级子菜单要在顶部展示？
 *
 *
 *
 */

