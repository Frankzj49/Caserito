<script setup>
import { computed } from 'vue'
import { formatoCLP } from '../utils/formato'
import { fechaHora, msDe } from '../utils/fechas'

const props = defineProps({
  venta: { type: Object, required: true },
  nombreLocal: { type: String, default: '' },
})
const emit = defineEmits(['cerrar'])

const imprimir = () => window.print()
const fecha = computed(() => fechaHora(msDe(props.venta.createdAt) || Date.now()))
</script>

<template>
  <div class="fondo-modal">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-comprobante">
      <!-- Solo en pantalla: es lo que el cajero necesita para entregar el dinero -->
      <div v-if="venta.metodoPago === 'efectivo' && venta.estado !== 'anulada'" class="vuelto-grande no-imprimir">
        <span>Vuelto</span>
        <strong>{{ formatoCLP(venta.vuelto) }}</strong>
        <small>Recibido {{ formatoCLP(venta.pagoCliente) }} · Total {{ formatoCLP(venta.total) }}</small>
      </div>

      <div class="comprobante-imprimible">
        <h2 id="titulo-comprobante" class="centrado">Comprobante interno</h2>
        <p class="centrado suave">No es una boleta tributaria.</p>
        <p v-if="venta.estado === 'anulada'" class="error centrado"><strong>VENTA ANULADA</strong></p>
        <p v-if="nombreLocal" class="centrado"><strong>{{ nombreLocal }}</strong></p>

        <p>
          <strong>Venta {{ venta.numero }}</strong><br />
          {{ fecha }}<br />
          {{ venta.cajaNombre }} · Atendió: {{ venta.empleadoNombre }}
        </p>

        <table class="tabla-comprobante">
          <tbody>
            <tr v-for="(i, n) in venta.items" :key="n">
              <td>
                {{ i.cantidad }} × {{ i.nombre }}
                <template v-if="i.descuento"><br /><small>Descuento −{{ formatoCLP(i.descuento) }}</small></template>
              </td>
              <td class="derecha">{{ formatoCLP(i.subtotal) }}</td>
            </tr>
          </tbody>
        </table>

        <p class="derecha">
          Neto: {{ formatoCLP(venta.neto) }}<br />
          IVA (19%) incluido: {{ formatoCLP(venta.iva) }}<br />
          <strong>Total: {{ formatoCLP(venta.total) }}</strong>
        </p>
        <p class="derecha">
          Pago: {{ venta.metodoPago === 'efectivo' ? 'Efectivo' : 'Tarjeta' }}
          <template v-if="venta.metodoPago === 'efectivo'">
            <br />Recibido: {{ formatoCLP(venta.pagoCliente) }}<br />Vuelto: {{ formatoCLP(venta.vuelto) }}
          </template>
        </p>
      </div>

      <div class="acciones no-imprimir">
        <button type="button" class="secundario" @click="emit('cerrar')">Cerrar</button>
        <button type="button" @click="imprimir">Imprimir</button>
      </div>
    </div>
  </div>
</template>
