<script setup>
// Campo de cantidad de stock: unidades enteras o, en productos por peso, kilos con decimales.
import { computed } from 'vue'
import { leerCantidadDeStock, textoCantidad } from '../utils/cantidad'

defineOptions({ inheritAttrs: false })
const props = defineProps({ porPeso: { type: Boolean, default: false } })
const modelo = defineModel({ type: [String, Number], default: '' })

// Se muestra lo que se entendió: "1.200" son 1,2 kilos, no mil doscientos.
const leido = computed(() => (props.porPeso ? leerCantidadDeStock(modelo.value, true) : null))
</script>

<template>
  <input v-if="porPeso" v-bind="$attrs" v-model="modelo" type="text" inputmode="decimal" autocomplete="off" />
  <input v-else v-bind="$attrs" v-model="modelo" type="number" min="0" step="1" />
  <small v-if="leido !== null" class="suave">Se registrará: {{ textoCantidad(leido, true) }}</small>
</template>
