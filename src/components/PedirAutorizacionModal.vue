<script setup>
import { onMounted, ref } from 'vue'
import { formatoCLP } from '../utils/formato'
import InputMonto from './InputMonto.vue'

const props = defineProps({
  titulo: { type: String, required: true },
  descripcion: { type: String, default: '' },
  etiquetaMonto: { type: String, default: '' }, // vacío = no se pide un monto
  maxMonto: { type: Number, default: 0 }, // 0 = sin tope
  valorInicial: { type: [Number, String], default: '' },
  motivoObligatorio: { type: Boolean, default: true },
})
const emit = defineEmits(['enviar', 'cerrar'])

const campoMonto = ref(null)
const campoMotivo = ref(null)
const monto = ref(props.valorInicial)
const motivo = ref('')
const error = ref('')

onMounted(() => (props.etiquetaMonto ? campoMonto.value?.focus() : campoMotivo.value?.focus()))

function enviar() {
  error.value = ''
  let valor = null

  if (props.etiquetaMonto) {
    valor = monto.value === '' ? NaN : Number(monto.value)
    if (!Number.isInteger(valor) || valor < 1) {
      error.value = 'Ingresa un monto válido: un número entero mayor que 0.'
      return
    }
    if (props.maxMonto && valor > props.maxMonto) {
      error.value = `El monto no puede superar ${formatoCLP(props.maxMonto)}.`
      return
    }
  }

  const razon = motivo.value.trim()
  if (props.motivoObligatorio && !razon) {
    error.value = 'Indica el motivo.'
    return
  }
  emit('enviar', { monto: valor, motivo: razon })
}
</script>

<template>
  <div class="fondo-modal" @click.self="emit('cerrar')">
    <form class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-pedir" @submit.prevent="enviar">
      <h2 id="titulo-pedir">{{ titulo }}</h2>
      <p v-if="descripcion">{{ descripcion }}</p>

      <template v-if="etiquetaMonto">
        <label for="pa-monto">{{ etiquetaMonto }}</label>
        <InputMonto id="pa-monto" ref="campoMonto" v-model="monto" required />
      </template>

      <label for="pa-motivo">Motivo {{ motivoObligatorio ? '' : '(opcional)' }}</label>
      <input
        id="pa-motivo"
        ref="campoMotivo"
        v-model="motivo"
        type="text"
        maxlength="120"
        :required="motivoObligatorio"
      />

      <p class="suave">El administrador recibirá la solicitud y deberá aprobarla.</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit">Pedir autorización</button>
      </div>
    </form>
  </div>
</template>
