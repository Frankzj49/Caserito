<script setup>
import { onMounted, ref } from 'vue'

// Aviso de "monto inusual". El foco queda en "Revisar el monto": si un lector de códigos manda otro Enter,
// solo vuelve a editar y no confirma nada sin querer.
defineProps({ mensaje: { type: String, required: true } })
const emit = defineEmits(['revisar', 'confirmar'])

const botonRevisar = ref(null)
onMounted(() => botonRevisar.value?.focus())
</script>

<template>
  <div class="aviso-caja" role="alert">
    <p>
      <strong>Revisa el monto antes de continuar.</strong>
      {{ mensaje }}
    </p>
    <div class="acciones">
      <button ref="botonRevisar" type="button" @click="emit('revisar')">Revisar el monto</button>
      <button type="button" class="secundario" @click="emit('confirmar')">Sí, es correcto</button>
    </div>
  </div>
</template>
