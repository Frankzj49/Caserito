<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import PinPad from './PinPad.vue'
import { formatoCLP } from '../utils/formato'
import { LIMITE_EFECTIVO_INICIAL, montoExcede } from '../utils/monto'
import ConfirmarMonto from './ConfirmarMonto.vue'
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
const revisando = ref(false) // monto inicial muy alto: se pide confirmar antes de abrir
watch(monto, () => (revisando.value = false))

watch(empleado, async (e) => {
  if (e) {
    await nextTick()
    campoMonto.value?.focus()
  }
})

function enviar(confirmado = false) {
  if (revisando.value && !confirmado) return // un Enter suelto no confirma
  error.value = ''
  const n = monto.value === '' ? NaN : Number(monto.value)
  if (!Number.isInteger(n) || n < 0) {
    error.value = 'El efectivo inicial debe ser un número entero, 0 o mayor.'
    return
  }
  if (!confirmado && montoExcede(n, LIMITE_EFECTIVO_INICIAL)) {
    revisando.value = true
    return
  }
  revisando.value = false
  emit('abrir', { empleado: empleado.value, montoInicial: n })
}

const mensajeRevision = computed(() => `El efectivo inicial es de ${formatoCLP(Number(monto.value))}, más alto de lo habitual. Comprueba que esté bien escrito.`)

function revisarMonto() {
  revisando.value = false
  campoMonto.value?.focus()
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

    <form v-else class="tarjeta-form" @submit.prevent="enviar()">
      <p>
        Hola, <strong>{{ empleado.nombre }}</strong>
      </p>
      <label for="monto-inicial">Efectivo inicial en la caja</label>
      <InputMonto id="monto-inicial" ref="campoMonto" v-model="monto" required />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <ConfirmarMonto v-if="revisando" :mensaje="mensajeRevision" @revisar="revisarMonto" @confirmar="enviar(true)" />
      <div v-else class="acciones">
        <button type="button" class="secundario" @click="empleado = null">No soy yo</button>
        <button type="submit" :disabled="procesando">
          {{ procesando ? 'Abriendo…' : 'Abrir turno' }}
        </button>
      </div>
    </form>
  </section>
</template>
