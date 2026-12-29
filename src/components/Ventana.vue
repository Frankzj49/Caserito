<script setup>
// Ventana de la caja sobre el <dialog> nativo: el navegador deja inactivo lo que queda
// detrás (Tab no se escapa) y al cerrarla devuelve el foco a donde estaba.
import { onBeforeUnmount, onMounted, onUnmounted, ref } from 'vue'

const props = defineProps({
  bloqueada: { type: Boolean, default: false }, // true = ni Escape ni el fondo la cierran
  cerrarConFondo: { type: Boolean, default: false },
})
const emit = defineEmits(['cerrar'])

const ventana = ref(null)
let desmontando = false

function pedirCierre() {
  if (!props.bloqueada) emit('cerrar')
}

// Se atiende Escape aquí y no solo en "cancel": Chrome ignora el preventDefault de "cancel"
// si se pulsa Escape dos veces seguidas, y cerraría la ventana a mitad de una venta.
// Se escucha en window porque, al deshabilitarse el botón enfocado, el foco queda fuera.
function alPulsarTecla(e) {
  if (e.key !== 'Escape') return
  e.preventDefault()
  if (!e.repeat) pedirCierre()
}

// Respaldo: el navegador la cerró por su cuenta (por ejemplo, el gesto "atrás" de Android).
function alCerrarse() {
  if (desmontando) return
  if (props.bloqueada) ventana.value?.showModal()
  else emit('cerrar')
}

function alHacerClic(e) {
  if (!props.cerrarConFondo || e.target !== ventana.value) return
  const r = ventana.value.getBoundingClientRect()
  const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
  if (!dentro) pedirCierre()
}

onMounted(() => {
  ventana.value.showModal()
  window.addEventListener('keydown', alPulsarTecla)
})

onBeforeUnmount(() => {
  desmontando = true
  ventana.value?.close() // close() es lo que devuelve el foco; quitar el elemento no basta
})
onUnmounted(() => window.removeEventListener('keydown', alPulsarTecla))
</script>

<template>
  <dialog ref="ventana" class="modal ventana" @cancel.prevent="pedirCierre" @close="alCerrarse" @click="alHacerClic">
    <slot />
  </dialog>
</template>
