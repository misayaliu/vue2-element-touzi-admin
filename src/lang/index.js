
// 引入i18n国际化插件
import { getToken} from '@/utils/auth'
import Vue from 'vue'
import VueI18n from 'vue-i18n'
process.env.NODE_ENV === "development" ? Vue.use(VueI18n) : Vue.use(VueI18n);

import enLocale from './en'
import zhLocale from './zh'
 
// 注册i18n实例并引入语言文件，文件格式等下解析
const i18n = new VueI18n({
  locale: getToken('lang') || 'zh',
  messages: {
    zh: {
      ...zhLocale
    },
    en: {
      ...enLocale
    },
  }
});

const updateDocumentLanguage = locale => { document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN' }
updateDocumentLanguage(i18n.locale)
i18n.vm.$watch('locale', updateDocumentLanguage)

export default i18n;
