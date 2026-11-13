<script setup>
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

// Si la sesión se cierra (o expira) mientras se usa una pantalla privada, volver al login.
watch(
  () => auth.perfil,
  (perfil) => {
    if (!perfil && !route.meta.publica) router.replace('/login')
  },
)
</script>

<template>
  <RouterView />
</template>
