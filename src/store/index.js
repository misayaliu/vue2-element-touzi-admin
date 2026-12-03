import Vue from 'vue'
import Vuex from 'vuex'

Vue.use(Vuex)


import user from './modules/user'
import permission from './modules/permission'
import menu from './modules/menu'
import chat from './modules/chat'

export default new Vuex.Store({
    modules: {
        user,
        permission,
        menu,
        chat
    }
});

