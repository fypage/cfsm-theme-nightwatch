import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import Dashboard from './views/Dashboard.vue'
import Detail from './views/Detail.vue'
import './styles.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: Dashboard },
    { path: '/server/:id', name: 'detail', component: Detail, props: true }
  ],
  scrollBehavior() { return { top: 0 } }
})

createApp(App).use(router).mount('#app')
