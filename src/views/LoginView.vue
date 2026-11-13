<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { usarEmuladores } from '../firebase'
import { MARCA } from '../marca'

const auth = useAuthStore()
const router = useRouter()

const email = ref('')
const clave = ref('')
const enviando = ref(false)

auth.error = ''

async function entrar() {
  enviando.value = true
  const perfil = await auth.iniciarSesion(email.value.trim(), clave.value)
  enviando.value = false
  if (perfil) router.replace(perfil.rol === 'admin' ? '/admin' : '/caja')
}
</script>

<template>
  <main class="login">
    <form class="tarjeta" @submit.prevent="entrar">
      <h1>{{ MARCA.nombre }}</h1>
      <p class="sub">Inicia sesión</p>

      <p v-if="usarEmuladores" class="aviso">Modo desarrollo: emuladores locales</p>

      <label for="email">Correo</label>
      <input id="email" v-model="email" type="email" autocomplete="username" required />

      <label for="clave">Contraseña</label>
      <input id="clave" v-model="clave" type="password" autocomplete="current-password" required />

      <p v-if="auth.error" class="error" role="alert">{{ auth.error }}</p>

      <button type="submit" :disabled="enviando">
        {{ enviando ? 'Ingresando…' : 'Ingresar' }}
      </button>
    </form>
  </main>
</template>
