<script setup>
import { useAuthStore } from '../stores/auth'
import { usarEmuladores } from '../firebase'

const auth = useAuthStore()
</script>

<template>
  <main class="contenedor">
    <h1>POS Core</h1>
    <p>Estructura base lista.</p>
    <ul>
      <li>
        Emuladores de Firebase:
        <strong>{{ usarEmuladores ? 'activados' : 'desactivados (proyecto real)' }}</strong>
      </li>
      <li>
        Sesión:
        <strong>{{ !auth.listo ? 'comprobando…' : auth.usuario ? 'iniciada' : 'sin iniciar' }}</strong>
      </li>
    </ul>
    <RouterLink to="/login">Ir al inicio de sesión</RouterLink>
  </main>
</template>
