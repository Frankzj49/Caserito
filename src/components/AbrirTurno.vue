<script setup>
import { nextTick, ref, watch } from 'vue'
import PinPad from './PinPad.vue'
import InputMonto from './InputMonto.vue'

defineProps({
  empleados: { type: Array, required: true }, // activos
  procesando: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir'])

const empleado = ref(null)
const monto = ref('')
const error = ref('')
const campoMonto = ref(null)

watch(empleado, async (e) => {
  if (e) {
    await nextTick()
    campoMonto.value?.focus()
  }
})

function enviar() {
  error.value = ''
  const n = monto.value === '' ? NaN : Number(monto.value)
  if (!Number.isInteger(n) || n < 0) {
    error.value = 'El efectivo inicial debe ser un número entero, 0 o mayor.'
    return
  }
  emit('abrir', { empleado: empleado.value, montoInicial: n })
}
</script>

<template>
  <section class="centro">
    <h2>Abrir turno</h2>

    <p v-if="!empleados.length" class="error" role="alert">
      No hay empleados activos. Pide al administrador que cree uno.
    </p>

    <template v-else-if="!empleado">
      <p class="suave">Ingresa tu PIN para comenzar.</p>
      <PinPad :empleados="empleados" @identificado="(e) => (empleado = e)" />
    </template>

    <form v-else class="tarjeta-form" @submit.prevent="enviar">
      <p>
        Hola, <strong>{{ empleado.nombre }}</strong>
      </p>
      <label for="monto-inicial">Efectivo inicial en la caja</label>
      <InputMonto id="monto-inicial" ref="campoMonto" v-model="monto" required />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="acciones">
        <button type="button" class="secundario" @click="empleado = null">No soy yo</button>
        <button type="submit" :disabled="procesando">
          {{ procesando ? 'Abriendo…' : 'Abrir turno' }}
        </button>
      </div>
    </form>
  </section>
</template>
