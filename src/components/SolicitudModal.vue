<script setup>
defineProps({
  titulo: { type: String, required: true },
  descripcion: { type: String, default: '' },
})
const emit = defineEmits(['cancelar'])
</script>

<template>
  <div class="fondo-modal">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-solicitud">
      <h2 id="titulo-solicitud">{{ titulo }}</h2>
      <p v-if="descripcion">{{ descripcion }}</p>
      <p class="espera" role="status">
        <span class="girando" aria-hidden="true"></span>
        Esperando la aprobación del administrador…
      </p>
      <p class="suave">La solicitud queda vigente 10 minutos. Si la cancelas, el administrador ya no podrá aprobarla.</p>
      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cancelar')">Cancelar solicitud</button>
      </div>
    </div>
  </div>
</template>
