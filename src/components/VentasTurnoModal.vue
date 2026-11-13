<script setup>
import { computed } from 'vue'
import { formatoCLP } from '../utils/formato'
import { horaCorta, msDe } from '../utils/fechas'

const props = defineProps({
  ventas: { type: Array, required: true },
})
const emit = defineEmits(['ver', 'cerrar'])

const ordenadas = computed(() =>
  [...props.ventas].sort((a, b) => msDe(b.createdAt) - msDe(a.createdAt)),
)
</script>

<template>
  <div class="fondo-modal" @click.self="emit('cerrar')">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-ventas">
      <h2 id="titulo-ventas">Ventas del turno</h2>
      <p v-if="!ordenadas.length" class="suave">Aún no hay ventas en este turno.</p>
      <div v-else class="desplazable">
        <table class="tabla">
          <thead>
            <tr><th>N°</th><th>Hora</th><th>Pago</th><th>Total</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="v in ordenadas" :key="v.id">
              <td>{{ v.numero }}</td>
              <td>{{ horaCorta(msDe(v.createdAt)) }}</td>
              <td>{{ v.metodoPago === 'efectivo' ? 'Efectivo' : 'Tarjeta' }}</td>
              <td>{{ formatoCLP(v.total) }}</td>
              <td><button class="secundario chico" @click="emit('ver', v)">Ver</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cerrar</button>
      </div>
    </div>
  </div>
</template>
