<script setup>
// Pide el peso de un producto que se vende por kilo antes de agregarlo al carro.
import { computed, onMounted, ref } from 'vue'
import { formatoCLP } from '../utils/formato'
import { MAX_GRAMOS, importe, leerPeso, textoCantidad } from '../utils/cantidad'
import { cantidadValida } from '../utils/venta'
import Ventana from './Ventana.vue'

const props = defineProps({
  nombre: { type: String, required: true },
  precio: { type: Number, required: true }, // por kilo
  enCarro: { type: Number, default: 0 }, // gramos que ya están en el carro
})
const emit = defineEmits(['confirmar', 'cerrar'])

const campo = ref(null)
const texto = ref('')
const error = ref('')
onMounted(() => campo.value?.focus())

const gramos = computed(() => leerPeso(texto.value))

function confirmar() {
  error.value = ''
  if (!cantidadValida({ precio: props.precio, porPeso: true }, gramos.value)) {
    error.value = `Peso no válido: escríbelo en kilos, por ejemplo 0,35 (máximo ${textoCantidad(MAX_GRAMOS, true)}).`
  } else if (props.enCarro + gramos.value > MAX_GRAMOS) {
    error.value = `Con lo que ya hay en el carro se superan los ${textoCantidad(MAX_GRAMOS, true)} por producto.`
  }
  if (error.value) campo.value?.select()
  else emit('confirmar', gramos.value)
}
</script>

<template>
  <Ventana aria-labelledby="titulo-peso" cerrar-con-fondo @cerrar="emit('cerrar')">
    <form @submit.prevent="confirmar">
      <h2 id="titulo-peso">{{ nombre }}</h2>
      <p>{{ formatoCLP(precio) }} por kilo</p>
      <p v-if="enCarro" class="suave">
        Ya hay {{ textoCantidad(enCarro, true) }} en el carro: este peso se sumará.
      </p>

      <label for="peso-kilos">Peso en kilos</label>
      <input
        id="peso-kilos"
        ref="campo"
        v-model="texto"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        placeholder="0,5"
        @input="error = ''"
      />
      <p class="peso-importe" role="status">
        <template v-if="gramos">
          {{ textoCantidad(gramos, true) }} = <strong>{{ formatoCLP(importe(precio, gramos, true)) }}</strong>
        </template>
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit">Agregar</button>
      </div>
    </form>
  </Ventana>
</template>
