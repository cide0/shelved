import { createApp } from 'vue'
import { createWebHistory } from 'vue-router'
import App from './App.vue'
import { createAppRouter } from './router.ts'
import '@fontsource-variable/figtree'
import './colors.css'
import './style.css'

createApp(App).use(createAppRouter(createWebHistory())).mount('#app')
