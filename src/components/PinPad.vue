<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { empleadoConPin } from '../utils/pin'

const props = defineProps({
  empleados: { type: Array, required: true }, // empleados activos
})
const emit = defineEmits(['identificado'])

const pin = ref('')
const error = ref('')
const verificando = ref(false)
const fallos = ref(0)
const bloqueadoHasta = ref(0)
const ahora = ref(Date.now())
let reloj = null

const restante = computed(() => Math.max(0, Math.ceil((bloqueadoHasta.value - ahora.value) / 1000)))
const bloqueado = computed(() => restante.value > 0)

function alPulsarTecla(e) {
  if (/^\d$/.test(e.key)) digito(e.key)
  else if (e.key === 'Backspace') borrar()
}

onMounted(() => {
  reloj = setInterval(() => {
    ahora.value = Date.now()
  }, 500)
  window.addEventListener('keydown', alPulsarTecla)
})

onUnmounted(() => {
  clearInterval(reloj)
  window.removeEventListener('keydown', alPulsarTecla)
})

function digito(d) {
  if (verificando.value || bloqueado.value || pin.value.length >= 4) return
  error.value = ''
  pin.value += d
  if (pin.value.length === 4) verificar()
}

function borrar() {
  if (verificando.value) return
  pin.value = pin.value.slice(0, -1)
}

async function verificar() {
  verificando.value = true
  const intento = pin.value
  const empleado = await empleadoConPin(intento, props.empleados)
  verificando.value = false
  pin.value = ''

  if (empleado) {
    fallos.value = 0
    emit('identificado', empleado)
    return
  }
  fallos.value += 1
  if (fallos.value >= 5) {
    fallos.value = 0
    bloqueadoHasta.value = Date.now() + 30000
    ahora.value = Date.now()
    error.value = 'Demasiados intentos.'
  } else {
    error.value = 'PIN incorrecto.'
  }
}
</script>

<template>
  <div class="pinpad">
    <div class="pinpad__puntos" aria-label="PIN ingresado">
      <span v-for="i in 4" :key="i" class="punto" :class="{ lleno: i <= pin.length }"></span>
    </div>

    <p v-if="bloqueado" class="error" role="alert">
      {{ error }} Espera {{ restante }} segundos.
    </p>
    <p v-else-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="verificando" class="suave">Verificando…</p>

    <div class="pinpad__teclas">
      <button v-for="n in [1, 2, 3, 4, 5, 6, 7, 8, 9]" :key="n" type="button" @click="digito(String(n))">
        {{ n }}
      </button>
      <span></span>
      <button type="button" @click="digito('0')">0</button>
      <button type="button" class="secundario" aria-label="Borrar" @click="borrar">⌫</button>
    </div>
  </div>
</template>
