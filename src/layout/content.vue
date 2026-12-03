<template>
    <div class="workspace-route-section">
        <transition name="fade">
            <router-view class="workspace-route-page"></router-view>
        </transition>
    </div>
</template>
<script>
    export default {
        name: '',
        data () {
            return {
                
            }
        },
        methods:{
            
        },
        created(){
            
        },
        mounted(){

        }
    }
</script>

<style scoped lang='less'>
    @media (prefers-reduced-motion: no-preference) {
        .fade-enter-active,
        .fade-leave-active {
            transition: opacity .18s ease-out
        }

        .fade-enter,
        .fade-leave-to {
            opacity: 0
        }
    }
</style>
