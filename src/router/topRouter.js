
export const topRouterMap = [
    {
        'parentName':'CHAT',
        'data':[
            {
                path: 'chatAssistant',
                name: 'chatAssistantWorkstation',
                meta: {
                    title: '智能客服',
                    icon: 'fa-comments',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/chatAssistant.vue')
            }
        ]
    },
    {
        'parentName':'EAP',
        'data':[

            {
                path: 'signList',
                name: 'signList',
                meta: {
                    title: '认领列表',
                    icon: 'fa-asterisk',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/orderList.vue')
            }

        ]
    },
    {
        'parentName':'SALES',
        'data':[

            {
                path: 'salesStatistics',
                name: 'salesStatistics',
                meta: {
                    title: '销量统计',
                    icon: 'fa-bar-chart',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/salesStatistics.vue')
            }

        ]
    },
    {
        'parentName':'PROFIT',
        'data':[
            {
                path: 'profitDashboard',
                name: 'profitDashboard',
                meta: {
                    title: '利润分析',
                    icon: 'fa-line-chart',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/profitDashboard.vue')
            }
        ]
    },
    {
        'parentName':'MARKET_SALES',
        'data':[
            {
                path: 'vehicleMarketSales',
                name: 'vehicleMarketSalesCenter',
                meta: {
                    title: '汽车市场销量',
                    icon: 'fa-line-chart',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/vehicleMarketSales.vue')
            }
        ]
    },
    {
        'parentName':'TODO',
        'data':[
            {
                path: 'todoList',
                name: 'todoList',
                meta: {
                    title: '待办事项',
                    icon: 'fa-check-square-o',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/todoList.vue')
            }
        ]
    },
    {
        'parentName':'FULFILLMENT',
        'data':[
            {
                path: 'marketplaceFulfillment',
                name: 'marketplaceFulfillment',
                meta: { title: '待处理订单', icon: 'fa-cube', routerType: 'topmenu' },
                component: () => import('@/page/infoManage/fulfillmentOrders.vue')
            }
        ]
    },
    {
        parentName:'SHIPPED_ORDERS',
        data:[
            {
                path: 'shippedOrders',
                name: 'shippedOrders',
                props: { shipped: true },
                meta: { title: '已发货订单', icon: 'fa-truck', routerType: 'topmenu' },
                component: () => import('@/page/infoManage/fulfillmentOrders.vue')
            }
        ]
    },
    {
        'parentName':'PACKING',
        'data':[
            {
                path: 'jdPackingQueue',
                name: 'jdPackingQueue',
                meta: {
                    title: '我的待打包',
                    icon: 'fa-cube',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/jdPackingQueue.vue')
            }
        ]
    },
    {
        'parentName':'INVENTORY',
        'data':[
            {
                path: 'warehouseInventory',
                name: 'warehouseInventory',
                meta: {
                    title: '仓库库存',
                    roles: ['warehouse-staff'],
                    excludeRoles: ['warehouse-worker'],
                    icon: 'fa-cubes',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/warehouseInventory.vue')
            },
            {
                path: 'warehouseInbound',
                name: 'warehouseInbound',
                meta: { title: '入库申请', icon: 'el-icon-box', routerType: 'topmenu' },
                component: () => import('@/page/infoManage/warehouseInbound.vue')
            },
            {
                path: 'warehousePurchases',
                name: 'warehousePurchases',
                meta: { title: '采购单', excludeRoles: ['warehouse-worker'], icon: 'el-icon-document', routerType: 'topmenu' },
                component: () => import('@/page/infoManage/warehousePurchases.vue')
            }
        ]
    },
    {
        'parentName':'VEHICLE',
        'data':[
            {
                path: 'vehicleVersionManage',
                name: 'vehicleVersionManage',
                meta: {
                    title: '车辆版本管理',
                    icon: 'fa-car',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/vehicleVersionManage.vue')
            }
        ]
    },
    {
        'parentName':'CURRENCY',
        'data':[
            {
                path: 'exchangeRateCenter',
                name: 'exchangeRateCenter',
                meta: {
                    title: '汇率中心',
                    icon: 'fa-exchange',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/exchangeRateCenter.vue')
            }
        ]
    },
    {
        'parentName':'EXCEL',
        'data':[
            {
                path: 'excelKeywordFilter',
                name: 'excelKeywordFilter',
                meta: {
                    title: 'Excel 关键词筛选',
                    icon: 'fa-filter',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/excelKeywordFilter.vue')
            }
        ]
    },
    {
        'parentName':'SYSTEM',
        'data':[
            {
                path: 'shopeeShopAuthorization',
                name: 'shopeeShopAuthorization',
                hidden: true,
                meta: { feature: 'SYSTEM' },
                redirect: { name: 'shopAuthorization', query: { platform: 'shopee' } }
            },
            {
                path: 'taskRunList',
                name: 'taskRunList',
                meta: {
                    title: '任务运行记录',
                    roles: ['platform-admin'],
                    platformWorkspace: true,
                    icon: 'fa-heartbeat',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/taskRunList.vue')
            }
        ]
    },
    {
        'parentName':'SETTINGS',
        'data':[
            {
                path: 'settingsCenter',
                name: 'settingsCenter',
                meta: {
                    title: '配置中心',
                    icon: 'el-icon-setting',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/settingsCenter.vue')
            },
            {
                path: 'shopAuthorization',
                name: 'shopAuthorization',
                meta: { title: '店铺授权', feature: 'SYSTEM', roles: ['shop-authorizer'], routerType: 'topmenu' },
                component: () => import('@/page/infoManage/shopAuthorization.vue')
            }
        ]
    },
    {
        parentName: 'MEMBERS',
        data: [{
            path: 'tenantMembers',
            name: 'tenantMembers',
            meta: { title: '成员管理', roles: ['tenant-admin'], routerType: 'topmenu' },
            component: () => import('@/page/infoManage/tenantMembers.vue')
        }]
    },
    {
        parentName: 'OZON_SETTINGS',
        data: [{
            path: 'ozonShopSettings',
            name: 'ozonShopSettings',
            hidden: true,
            redirect: { name: 'shopAuthorization', query: { platform: 'ozon' } }
        }]
    },
    {
        parentName: 'COMMISSION',
        data: [{
            path: 'commissionCenter',
            name: 'commissionCenter',
                meta: { title: '抽佣账单', roles: ['platform-owner'], platformWorkspace: true, routerType: 'topmenu' },
            component: () => import('@/page/infoManage/commissionCenter.vue')
        }]
    },
    {
        'parentName':'SAAS',
        'data':[
            {
                path: 'saasAuthorization',
                name: 'saasAuthorization',
                meta: {
                    title: '租户管理',
                    icon: 'fa-shield',
                    roles: ['platform-admin'],
                    platformWorkspace: true,
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/saasAuthorization.vue')
            }
        ]
    },
    {
        'parentName':'ANALYZE',
        'data':[

            {
                path: 'businessAnalyze',
                name: 'businessAnalyze',
                meta: {
                    title: '经营分析',
                    icon: 'fa-asterisk',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/businessAnalyse.vue')
            }

        ]
    },
    {
        'parentName':'ATTRIBUTION',
        'data':[
            {
                path: 'productAttribution',
                name: 'productAttribution',
                meta: {
                    title: '商品归因分析',
                    icon: 'fa-random',
                    routerType: 'topmenu'
                },
                component: () => import('@/page/infoManage/productAttribution.vue')
            }
        ]
    }
]


