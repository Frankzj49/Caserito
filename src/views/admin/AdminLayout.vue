<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuthStore } from '../../stores/auth'
import { MARCA } from '../../marca'
import PanelNotificaciones from '../../components/PanelNotificaciones.vue'

const auth = useAuthStore()
const router = useRouter()
const nombreLocal = ref('')

onMounted(async () => {
  try {
    const snap = await getDoc(doc(db, 'locales', auth.localId))
    nombreLocal.value = snap.exists() ? snap.data().nombre : ''
  } catch {
    nombreLocal.value = ''
  }
})

async function salir() {
  await auth.cerrarSesion()
  router.replace('/login')
}
</script>

<template>
  <div class="app-admin">
    <header class="barra">
      <div class="marca">
        <strong>{{ MARCA.nombre }}</strong>
        <span v-if="nombreLocal"> · {{ nombreLocal }}</span>
      </div>
      <nav>
        <RouterLink :to="{ name: 'admin-resumen' }">Resumen</RouterLink>
        <RouterLink :to="{ name: 'admin-productos' }">Productos</RouterLink>
        <RouterLink :to="{ name: 'admin-categorias' }">Categorías</RouterLink>
        <RouterLink :to="{ name: 'admin-proveedores' }">Proveedores</RouterLink>
        <RouterLink :to="{ name: 'admin-cajas' }">Cajas</RouterLink>
        <RouterLink :to="{ name: 'admin-empleados' }">Empleados</RouterLink>
      </nav>
      <PanelNotificaciones />
      <button class="secundario" @click="salir">Cerrar sesión</button>
    </header>
    <main class="contenido">
      <RouterView />
    </main>
  </div>
</template>
