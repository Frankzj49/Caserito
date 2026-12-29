<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { formatoCLP } from '../utils/formato'
import { MARGEN_RECIBIDO, recibidoExcesivo, vueltoDe } from '../utils/venta'
import InputMonto from './InputMonto.vue'
import Ventana from './Ventana.vue'

const props = defineProps({
  total: { type: Number, required: true },
  procesando: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
const emit = defineEmits(['confirmar', 'cerrar'])

const campoRecibido = ref(null)
const metodo = ref('efectivo')
const texto = ref('')
const avisoRecibido = ref('')
const billetes = [1000, 2000, 5000, 10000, 20000]

onMounted(() => campoRecibido.value?.focus())

const recibido = computed(() => (texto.value === '' ? NaN : Number(texto.value)))
const excesivo = computed(() => recibidoExcesivo(props.total, recibido.value))
const recibidoValido = computed(
  () => Number.isInteger(recibido.value) && recibido.value >= props.total && !excesivo.value,
)
const vuelto = computed(() => (recibidoValido.value ? vueltoDe(props.total, recibido.value) : 0))
const puedeConfirmar = computed(
  () => !props.procesando && (metodo.value === 'tarjeta' || recibidoValido.value),
)

watch(texto, (t) => {
  if (t !== '') avisoRecibido.value = ''
})

// El lector escribe el código y pulsa Enter: si el monto es excesivo no se cobra, se vacía
// el campo y se avisa.
function rechazarExcesivo() {
  texto.value = ''
  avisoRecibido.value = `No se registró la venta: el monto superaba el total en más de ${formatoCLP(MARGEN_RECIBIDO)}. Si escaneaste un producto, pulsa «Volver» para agregarlo.`
  campoRecibido.value?.focus()
}

function confirmar() {
  if (!props.procesando && metodo.value === 'efectivo' && excesivo.value) {
    rechazarExcesivo()
    return
  }
  if (!puedeConfirmar.value) return
  emit('confirmar', {
    metodo: metodo.value,
    recibido: metodo.value === 'efectivo' ? recibido.value : props.total,
  })
}
</script>

<template>
  <Ventana aria-labelledby="titulo-cobro" :bloqueada="procesando" @cerrar="emit('cerrar')">
    <form @submit.prevent="confirmar">
      <h2 id="titulo-cobro">Cobrar</h2>
      <p class="total-grande">{{ formatoCLP(total) }}</p>

      <div class="pestanas" role="group" aria-label="Método de pago">
        <button
          type="button"
          :class="{ activa: metodo === 'efectivo' }"
          :aria-pressed="metodo === 'efectivo'"
          @click="metodo = 'efectivo'"
        >
          Efectivo
        </button>
        <button
          type="button"
          :class="{ activa: metodo === 'tarjeta' }"
          :aria-pressed="metodo === 'tarjeta'"
          @click="metodo = 'tarjeta'"
        >
          Tarjeta
        </button>
      </div>

      <template v-if="metodo === 'efectivo'">
        <label for="recibido">Efectivo recibido</label>
        <InputMonto id="recibido" ref="campoRecibido" v-model="texto" />

        <div class="billetes">
          <button type="button" class="secundario chico" @click="texto = String(total)">Exacto</button>
          <button
            v-for="b in billetes"
            :key="b"
            type="button"
            class="secundario chico"
            @click="texto = String(b)"
          >
            {{ formatoCLP(b) }}
          </button>
        </div>

        <p class="vuelto">
          Vuelto:
          <strong>{{ recibidoValido ? formatoCLP(vuelto) : '—' }}</strong>
        </p>
        <p v-if="avisoRecibido" class="error" role="alert">{{ avisoRecibido }}</p>
        <p v-else-if="excesivo" class="error">El efectivo recibido es demasiado alto. Revisa el monto.</p>
        <p v-else-if="texto !== '' && !recibidoValido" class="error">El efectivo recibido no alcanza.</p>
      </template>

      <p v-else class="suave">Cobra el monto exacto en la máquina de tarjetas y confirma.</p>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="acciones">
        <button type="button" class="secundario" :disabled="procesando" @click="emit('cerrar')">
          Volver
        </button>
        <!-- Con un monto excesivo sigue activo: si no, el Enter del lector no llegaría a confirmar(). -->
        <button type="submit" :disabled="!puedeConfirmar && (procesando || !excesivo)">
          {{ procesando ? 'Registrando…' : 'Confirmar venta' }}
        </button>
      </div>
    </form>
  </Ventana>
</template>
