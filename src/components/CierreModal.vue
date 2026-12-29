<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from '../stores/auth'
import { registrarActividad } from '../utils/actividad'
import { formatoCLP } from '../utils/formato'
import { LIMITE_DIFERENCIA_CIERRE, montoExcede } from '../utils/monto'
import ConfirmarMonto from './ConfirmarMonto.vue'
import InputMonto from './InputMonto.vue'
import Ventana from './Ventana.vue'

const props = defineProps({
  turno: { type: Object, required: true },
  caja: { type: Object, required: true },
  empleado: { type: Object, required: true },
  resumenVentas: { type: Object, required: true },
  resumenMovs: { type: Object, required: true },
  esperado: { type: Number, required: true },
})
const emit = defineEmits(['cerrar', 'cerrado'])

const auth = useAuthStore()
const campoContado = ref(null)
const texto = ref('')

onMounted(() => campoContado.value?.focus())
const error = ref('')
const guardando = ref(false)
const revisando = ref(false) // diferencia muy grande: se pide confirmar antes de cerrar
watch(texto, () => (revisando.value = false))

const contado = computed(() => (texto.value === '' ? NaN : Number(texto.value)))
const contadoValido = computed(() => Number.isInteger(contado.value) && contado.value >= 0)
const diferencia = computed(() => (contadoValido.value ? contado.value - props.esperado : null))

async function cerrarTurno(confirmado = false) {
  if (revisando.value && !confirmado) return // un Enter suelto no confirma
  error.value = ''
  if (!contadoValido.value) {
    error.value = 'Ingresa el efectivo contado (un número entero, 0 o mayor).'
    return
  }
  const dif = diferencia.value
  if (!confirmado && montoExcede(dif, LIMITE_DIFERENCIA_CIERRE)) {
    revisando.value = true
    return
  }
  revisando.value = false

  guardando.value = true
  try {
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales', auth.localId, 'turnos', props.turno.id), {
      estado: 'cerrado',
      cerradoEn: serverTimestamp(),
      efectivoContado: contado.value,
      efectivoEsperado: props.esperado,
      diferencia: dif,
      cerradoPorEmpleadoId: props.empleado.id,
      cerradoPorEmpleadoNombre: props.empleado.nombre,
      resumen: {
        cantidadVentas: props.resumenVentas.cantidad,
        totalVentas: props.resumenVentas.total,
        efectivo: props.resumenVentas.efectivo,
        tarjeta: props.resumenVentas.tarjeta,
        ingresos: props.resumenMovs.ingresos,
        retiros: props.resumenMovs.retiros,
      },
    })
    registrarActividad(lote, auth.perfil, {
      tipo: dif === 0 ? 'turno_cerrado' : 'diferencia_caja',
      categoria: 'caja',
      mensaje:
        dif === 0
          ? `Turno cerrado en ${props.caja.nombre}: la caja cuadra`
          : `Diferencia de caja en ${props.caja.nombre}: ${dif > 0 ? 'sobran' : 'faltan'} ${formatoCLP(Math.abs(dif))}`,
      entidadId: props.turno.id,
      cajaId: props.caja.id,
      empleadoNombre: props.empleado.nombre,
    })
    await lote.commit()
    emit('cerrado')
  } catch {
    error.value = 'No se pudo cerrar el turno. Revisa tu conexión e inténtalo de nuevo.'
  } finally {
    guardando.value = false
  }
}
const mensajeRevision = computed(() =>
  diferencia.value === null
    ? ''
    : `La diferencia es de ${formatoCLP(Math.abs(diferencia.value))} (${diferencia.value > 0 ? 'sobran' : 'faltan'}). Comprueba que el efectivo contado esté bien escrito.`
)

function revisarMonto() {
  revisando.value = false
  campoContado.value?.focus()
}
</script>

<template>
  <Ventana aria-labelledby="titulo-cierre" cerrar-con-fondo :bloqueada="guardando" @cerrar="emit('cerrar')">
    <form @submit.prevent="cerrarTurno()">
      <h2 id="titulo-cierre">Cerrar turno</h2>

      <table class="tabla-comprobante">
        <tbody>
          <tr><td>Efectivo inicial</td><td class="derecha">{{ formatoCLP(turno.montoInicial) }}</td></tr>
          <tr><td>Ventas en efectivo</td><td class="derecha">{{ formatoCLP(resumenVentas.efectivo) }}</td></tr>
          <tr><td>Ingresos de efectivo</td><td class="derecha">{{ formatoCLP(resumenMovs.ingresos) }}</td></tr>
          <tr><td>Retiros de efectivo</td><td class="derecha">− {{ formatoCLP(resumenMovs.retiros) }}</td></tr>
          <tr class="total"><td>Efectivo que debería haber</td><td class="derecha">{{ formatoCLP(esperado) }}</td></tr>
        </tbody>
      </table>
      <p class="suave">
        Ventas del turno: {{ resumenVentas.cantidad }} · {{ formatoCLP(resumenVentas.total) }}
        (tarjeta: {{ formatoCLP(resumenVentas.tarjeta) }})
      </p>

      <label for="ci-contado">Efectivo contado en la caja</label>
      <InputMonto id="ci-contado" ref="campoContado" v-model="texto" required />

      <p v-if="diferencia !== null" :class="diferencia === 0 ? 'ok' : 'error'">
        <template v-if="diferencia === 0">La caja cuadra.</template>
        <template v-else-if="diferencia > 0">Sobran {{ formatoCLP(diferencia) }}.</template>
        <template v-else>Faltan {{ formatoCLP(-diferencia) }}.</template>
      </p>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <ConfirmarMonto v-if="revisando" :mensaje="mensajeRevision" @revisar="revisarMonto" @confirmar="cerrarTurno(true)" />
      <div v-else class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit" :disabled="guardando">{{ guardando ? 'Cerrando…' : 'Cerrar turno' }}</button>
      </div>
    </form>
  </Ventana>
</template>
