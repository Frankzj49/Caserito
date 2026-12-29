import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './styles/base.css'
import './styles/panel.css'
import './styles/notificaciones.css'
import './styles/personal.css'
import './styles/caja.css'
import './styles/autorizaciones.css'
import './styles/accesible.css'

createApp(App).use(createPinia()).use(router).mount('#app')
