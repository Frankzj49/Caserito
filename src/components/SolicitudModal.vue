<script setup>
import Ventana from './Ventana.vue'

defineProps({
  titulo: { type: String, required: true },
  descripcion: { type: String, default: '' },
})
const emit = defineEmits(['cancelar'])
</script>

<template>
  <!-- Escape no la cancela y el foco parte en el título: un Enter del lector no debe cancelarla -->
  <Ventana aria-labelledby="titulo-solicitud" bloqueada>
    <h2 id="titulo-solicitud" tabindex="-1" autofocus>{{ titulo }}</h2>
    <p v-if="descripcion">{{ descripcion }}</p>
    <p class="espera" role="status">
      <span class="girando" aria-hidden="true"></span>
      Esperando la aprobación del administrador…
    </p>
    <p class="suave">La solicitud queda vigente 10 minutos. Si la cancelas, el administrador ya no podrá aprobarla.</p>
    <div class="acciones">
      <button type="button" class="secundario" @click="emit('cancelar')">Cancelar solicitud</button>
    </div>
  </Ventana>
</template>
