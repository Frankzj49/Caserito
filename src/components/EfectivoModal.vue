<script setup>
import { computed, ref, watch } from 'vue'
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from '../stores/auth'
import { registrarActividad } from '../utils/actividad'
import { formatoCLP } from '../utils/formato'
import { LIMITE_MOVIMIENTO, montoExcede } from '../utils/monto'
import ConfirmarMonto from './ConfirmarMonto.vue'
import InputMonto from './InputMonto.vue'
import Ventana from './Ventana.vue'

const props = defineProps({
  turno: { type: Object, required: true },
  caja: { type: Object, required: true },
  empleado: { type: Object, required: true },
})
const emit = defineEmits(['cerrar'])

const auth = useAuthStore()
const tipo = ref('retiro')
const monto = ref('')
const motivo = ref('')
const error = ref('')
const guardando = ref(false)
const campoMonto = ref(null)
const revisando = ref(false) // monto muy alto: se pide confirmar antes de guardar
watch(monto, () => (revisando.value = false))

async function guardar(confirmado = false) {
  if (revisando.value && !confirmado) return // un Enter suelto no confirma
  error.value = ''
  const n = monto.value === '' ? NaN : Number(monto.value)
  if (!Number.isInteger(n) || n <= 0) {
    error.value = 'El monto debe ser un número entero mayor que 0.'
    return
  }
  const razon = motivo.value.trim()
  if (tipo.value === 'retiro' && !razon) {
    error.value = 'Indica el motivo del retiro.'
    return
  }

  if (!confirmado && montoExcede(n, LIMITE_MOVIMIENTO)) {
    revisando.value = true
    return
  }
  revisando.value = false

  guardando.value = true
  try {
    const base = ['locales', auth.localId]
    const lote = writeBatch(db)
    const ref = doc(collection(db, ...base, 'movimientosEfectivo'))
    lote.set(ref, {
      turnoId: props.turno.id,
      cajaId: props.caja.id,
      tipo: tipo.value,
      monto: n,
      motivo: razon,
      empleadoId: props.empleado.id,
      empleadoNombre: props.empleado.nombre,
      createdAt: serverTimestamp(),
    })
    registrarActividad(lote, auth.perfil, {
      tipo: tipo.value === 'retiro' ? 'retiro_efectivo' : 'ingreso_efectivo',
      categoria: 'caja',
      mensaje: `${tipo.value === 'retiro' ? 'Retiro' : 'Ingreso'} de efectivo en ${props.caja.nombre}: ${formatoCLP(n)}${razon ? ` (${razon})` : ''}`,
      entidadId: ref.id,
      cajaId: props.caja.id,
      empleadoNombre: props.empleado.nombre,
    })
    await lote.commit()
    emit('cerrar')
  } catch {
    error.value = 'No se pudo registrar. Revisa tu conexión e inténtalo de nuevo.'
  } finally {
    guardando.value = false
  }
}
const mensajeRevision = computed(() => `${tipo.value === 'retiro' ? 'El retiro' : 'El ingreso'} es de ${formatoCLP(Number(monto.value))}, más alto de lo habitual. Comprueba que esté bien escrito.`)

function revisarMonto() {
  revisando.value = false
  campoMonto.value?.focus()
}
</script>

<template>
  <Ventana aria-labelledby="titulo-efectivo" cerrar-con-fondo :bloqueada="guardando" @cerrar="emit('cerrar')">
    <form @submit.prevent="guardar()">
      <h2 id="titulo-efectivo">Retiro o ingreso de efectivo</h2>

      <fieldset class="opciones">
        <legend>¿Qué quieres registrar?</legend>
        <label class="opcion"><input v-model="tipo" type="radio" value="retiro" /> Retiro (sale dinero de la caja)</label>
        <label class="opcion"><input v-model="tipo" type="radio" value="ingreso" /> Ingreso (entra dinero a la caja)</label>
      </fieldset>

      <label for="ef-monto">Monto</label>
      <InputMonto id="ef-monto" ref="campoMonto" v-model="monto" required />

      <label for="ef-motivo">Motivo {{ tipo === 'retiro' ? '' : '(opcional)' }}</label>
      <input id="ef-motivo" v-model="motivo" type="text" maxlength="120" :required="tipo === 'retiro'" />

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <ConfirmarMonto v-if="revisando" :mensaje="mensajeRevision" @revisar="revisarMonto" @confirmar="guardar(true)" />
      <div v-else class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </Ventana>
</template>
