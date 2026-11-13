<script setup>
import { ref } from 'vue'

defineProps({
  titulo: { type: String, required: true },
  email: { type: String, required: true },
  clave: { type: String, required: true },
})
const emit = defineEmits(['cerrar'])

const copiado = ref('')

async function copiar(texto, que) {
  try {
    await navigator.clipboard.writeText(texto)
    copiado.value = que
  } catch {
    copiado.value = ''
  }
}
</script>

<template>
  <div class="fondo-modal">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-credenciales">
      <h2 id="titulo-credenciales">{{ titulo }}</h2>
      <p>
        Anota estos datos ahora e ingrésalos en el computador de la caja.
        <strong>La contraseña no se vuelve a mostrar.</strong>
      </p>

      <div class="credenciales">
        <label>Correo de acceso</label>
        <div class="fila-copiar">
          <code>{{ email }}</code>
          <button type="button" class="secundario chico" @click="copiar(email, 'correo')">
            {{ copiado === 'correo' ? 'Copiado' : 'Copiar' }}
          </button>
        </div>

        <label>Contraseña</label>
        <div class="fila-copiar">
          <code>{{ clave }}</code>
          <button type="button" class="secundario chico" @click="copiar(clave, 'clave')">
            {{ copiado === 'clave' ? 'Copiada' : 'Copiar' }}
          </button>
        </div>
      </div>

      <div class="acciones">
        <button type="button" @click="emit('cerrar')">Ya los anoté</button>
      </div>
    </div>
  </div>
</template>
