<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../firebase'
import { MARCA } from '../marca'
import { useAuthStore } from '../stores/auth'
import { useColeccion } from '../composables/useColeccion'
import { registrarActividad } from '../utils/actividad'
import { formatoCLP } from '../utils/formato'
import { horaCorta, msDe } from '../utils/fechas'
import { efectivoEsperado, resumenDeMovimientos, resumenDeVentas } from '../utils/venta'
import AbrirTurno from '../components/AbrirTurno.vue'
import CierreModal from '../components/CierreModal.vue'
import ComprobanteModal from '../components/ComprobanteModal.vue'
import EfectivoModal from '../components/EfectivoModal.vue'
import PinPad from '../components/PinPad.vue'
import PuntoDeVenta from '../components/PuntoDeVenta.vue'
import Ventana from '../components/Ventana.vue'
import VentasTurnoModal from '../components/VentasTurnoModal.vue'
import PedirAutorizacionModal from '../components/PedirAutorizacionModal.vue'
import SolicitudModal from '../components/SolicitudModal.vue'
import { useAutorizacion } from '../composables/useAutorizacion'
import { registrarAnulacion } from '../utils/anulacion'
import { VIGENCIA_MS } from '../utils/autorizaciones'

const auth = useAuthStore()
const router = useRouter()
const base = ['locales', auth.localId]
const cajaId = auth.perfil.cajaId

const nombreLocal = ref('')
const caja = ref(null) // documento de la caja
const turno = ref(undefined) // undefined = cargando, null = sin turno abierto
const ventasTurno = ref([])
const movimientosTurno = ref([])
const empleadoActual = ref(null) // { id, nombre }
const modal = ref(null) // { tipo: 'cambiar' | 'efectivo' | 'cierre' | 'ventas' | 'comprobante', venta? }
const puntoDeVenta = ref(null)
const mensaje = ref('')
const abriendo = ref(false)
const lineasEnCarro = ref(0)
const avisoCarro = ref('')
const avisoAccion = ref('')
const anularVenta = ref(null) // venta para la que se está pidiendo la anulación
const {
  solicitud: solicitudAnulacion,
  pedir: pedirAutorizacion,
  esperar: esperarAutorizacion,
  cancelar: cancelarSolicitudAnulacion,
} = useAutorizacion()
const enLinea = ref(navigator.onLine)

// Ventas guardadas en este navegador que el servidor todavía no confirma (sin Internet).
// Se muestran solo si siguen así más de unos segundos: al vender con conexión normal la
// confirmación tarda una fracción de segundo y el aviso parpadearía.
const ventasPendientes = ref(0)
const ventasPendientesVisibles = ref(0)
let temporizadorPendientes = null
watch(ventasPendientes, (n) => {
  clearTimeout(temporizadorPendientes)
  if (n === 0) {
    ventasPendientesVisibles.value = 0
    return
  }
  temporizadorPendientes = setTimeout(() => (ventasPendientesVisibles.value = n), 3000)
})

const { items: empleados } = useColeccion('empleados')
const { items: productos, cargando: cargandoProductos } = useColeccion('productos')

const empleadosActivos = computed(() => empleados.value.filter((e) => e.activo !== false))

// El empleado actual solo vale mientras siga activo.
const empleado = computed(() => {
  const actual = empleadoActual.value
  if (!actual) return null
  if (!empleados.value.length) return actual
  const e = empleados.value.find((x) => x.id === actual.id)
  return e && e.activo !== false ? { id: e.id, nombre: e.nombre } : null
})

const resumenVentas = computed(() => resumenDeVentas(ventasTurno.value))
const resumenMovs = computed(() => resumenDeMovimientos(movimientosTurno.value))
const esperado = computed(() =>
  turno.value ? efectivoEsperado(turno.value.montoInicial, resumenVentas.value, resumenMovs.value) : 0,
)
const cargando = computed(() => !caja.value || turno.value === undefined || cargandoProductos.value)

// ---- Empleado actual: se recuerda para este turno en este navegador ----
const claveEmpleado = (turnoId) => `caserito:empleado:${turnoId}`

function guardarEmpleado(turnoId, e) {
  try {
    localStorage.setItem(claveEmpleado(turnoId), JSON.stringify({ id: e.id, nombre: e.nombre }))
  } catch {
    // Sin almacenamiento: habrá que identificarse de nuevo al recargar.
  }
}

function restaurarEmpleado(turnoId) {
  try {
    const guardado = localStorage.getItem(claveEmpleado(turnoId))
    empleadoActual.value = guardado ? JSON.parse(guardado) : null
  } catch {
    empleadoActual.value = null
  }
}

function elegirEmpleado(e) {
  empleadoActual.value = { id: e.id, nombre: e.nombre }
  if (turno.value) guardarEmpleado(turno.value.id, e)
  modal.value = null
}

// ---- Anulación en curso: se recuerda para retomarla si se recarga la página ----
// Solo se guarda el id de la solicitud; lo demás se lee de Firestore.
const claveAnulacion = (turnoId) => `caserito:anulacion:${turnoId}`

function recordarAnulacion(turnoId, autorizacionId) {
  try {
    localStorage.setItem(claveAnulacion(turnoId), autorizacionId)
  } catch {
    // Sin almacenamiento: si se recarga la página habrá que pedir la anulación de nuevo.
  }
}

function anulacionRecordada(turnoId) {
  try {
    return localStorage.getItem(claveAnulacion(turnoId))
  } catch {
    return null
  }
}

function olvidarAnulacion(turnoId) {
  try {
    localStorage.removeItem(claveAnulacion(turnoId))
  } catch {
    // nada que limpiar
  }
}

// ---- Suscripciones ----
let cancelar = []
let cancelarTurno = []

const alCambiarConexion = () => {
  enLinea.value = navigator.onLine
}

onMounted(async () => {
  window.addEventListener('online', alCambiarConexion)
  window.addEventListener('offline', alCambiarConexion)

  try {
    const snap = await getDoc(doc(db, ...base))
    nombreLocal.value = snap.exists() ? snap.data().nombre : ''
  } catch {
    nombreLocal.value = ''
  }

  cancelar = [
    onSnapshot(doc(db, ...base, 'cajas', cajaId), (snap) => {
      caja.value = snap.exists() ? { id: snap.id, ...snap.data() } : null
    }),
    onSnapshot(
      query(
        collection(db, ...base, 'turnos'),
        where('cajaId', '==', cajaId),
        where('estado', '==', 'abierto'),
        limit(1),
      ),
      (snap) => {
        turno.value = snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() }
      },
    ),
  ]
})

onUnmounted(() => {
  window.removeEventListener('online', alCambiarConexion)
  window.removeEventListener('offline', alCambiarConexion)
  window.removeEventListener('beforeunload', avisarAlSalir)
  clearTimeout(temporizadorPendientes)
  cancelar.forEach((c) => c())
  cancelarTurno.forEach((c) => c())
})

// Al abrirse o cambiar el turno: escuchar sus ventas y movimientos de efectivo.
watch(
  () => turno.value?.id,
  (id) => {
    cancelarTurno.forEach((c) => c())
    cancelarTurno = []
    ventasTurno.value = []
    movimientosTurno.value = []
    ventasPendientes.value = 0
    if (!id) {
      empleadoActual.value = null
      return
    }
    restaurarEmpleado(id)
    const delTurno = (nombre) =>
      query(
        collection(db, ...base, nombre),
        where('cajaId', '==', cajaId),
        where('turnoId', '==', id),
      )
    cancelarTurno = [
      onSnapshot(delTurno('ventas'), { includeMetadataChanges: true }, (snap) => {
        ventasTurno.value = snap.docs.map((d) => ({
          id: d.id,
          ...d.data({ serverTimestamps: 'estimate' }),
        }))
        ventasPendientes.value = snap.docs.filter((d) => d.metadata.hasPendingWrites).length
      }),
      onSnapshot(delTurno('movimientosEfectivo'), (snap) => {
        movimientosTurno.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      }),
    ]
  },
  { immediate: true },
)

// ---- Acciones ----
async function abrirTurno({ empleado: emp, montoInicial }) {
  mensaje.value = ''
  abriendo.value = true
  try {
    const lote = writeBatch(db)
    const ref = doc(collection(db, ...base, 'turnos'))
    lote.set(ref, {
      cajaId,
      cajaNombre: caja.value.nombre,
      estado: 'abierto',
      montoInicial,
      empleadoId: emp.id,
      empleadoNombre: emp.nombre,
      abiertoEn: serverTimestamp(),
    })
    registrarActividad(lote, auth.perfil, {
      tipo: 'turno_abierto',
      categoria: 'caja',
      mensaje: `Turno abierto en ${caja.value.nombre} por ${emp.nombre} (efectivo inicial ${formatoCLP(montoInicial)})`,
      entidadId: ref.id,
      cajaId,
      empleadoNombre: emp.nombre,
    })
    guardarEmpleado(ref.id, emp)
    await lote.commit()
  } catch {
    mensaje.value = 'No se pudo abrir el turno. Revisa tu conexión e inténtalo de nuevo.'
  } finally {
    abriendo.value = false
  }
}

function alVender(venta) {
  modal.value = { tipo: 'comprobante', venta }
}

// Después del comprobante, el cajero sigue con la venta siguiente: foco al buscador.
function cerrarComprobante() {
  modal.value = null
  puntoDeVenta.value?.enfocar()
}

function alCerrarTurno() {
  if (turno.value) {
    try {
      localStorage.removeItem(claveEmpleado(turno.value.id))
    } catch {
      // nada que limpiar
    }
  }
  empleadoActual.value = null
  modal.value = null
}

// Una venta a medias pertenece al empleado que la empezó: no se cambia de empleado, no se
// cierra el turno ni la sesión hasta cobrarla o vaciarla.
function bloqueadoPorCarro(accion) {
  avisoCarro.value =
    lineasEnCarro.value > 0 ? `Hay una venta en curso. Cóbrala o vacíala antes de ${accion}.` : ''
  return avisoCarro.value !== ''
}

function abrirModal(tipo) {
  if (tipo === 'cambiar' && bloqueadoPorCarro('cambiar de empleado')) return
  if (tipo === 'cierre' && bloqueadoPorCarro('cerrar el turno')) return
  avisoCarro.value = ''
  modal.value = { tipo }
}

// Al recargar o cerrar la pestaña con una venta en curso, el navegador pide confirmar
// (el texto lo pone el navegador). El carro solo vive en esta pantalla y se perdería.
function avisarAlSalir(evento) {
  evento.preventDefault()
  evento.returnValue = '' // navegadores antiguos
}

watch(lineasEnCarro, (n) => {
  if (n > 0) window.addEventListener('beforeunload', avisarAlSalir)
  else {
    window.removeEventListener('beforeunload', avisarAlSalir)
    avisoCarro.value = ''
  }
})

// Anular una venta del turno: se pide la autorización y, si se aprueba, se anula en un solo lote.
function pedirAnulacion(venta) {
  avisoAccion.value = ''
  modal.value = null
  if (!enLinea.value) {
    avisoAccion.value = 'Sin conexión a Internet: no se puede pedir la autorización.'
    return
  }
  anularVenta.value = venta
}

async function enviarAnulacion({ motivo }) {
  const venta = anularVenta.value
  const emp = empleado.value
  const turnoId = turno.value?.id
  anularVenta.value = null
  if (!venta || !emp || !turnoId) return

  try {
    const r = await pedirAutorizacion({
      perfil: auth.perfil,
      caja: caja.value,
      empleado: emp,
      tipo: 'anular_venta',
      motivo,
      ventaId: venta.id,
      detalle: {
        texto: `Anular la venta ${venta.numero} por ${formatoCLP(venta.total)} (${venta.metodoPago === 'efectivo' ? 'efectivo' : 'tarjeta'})`,
        numero: venta.numero,
        total: venta.total,
      },
      ...textosDeAnulacion(venta, motivo),
      alCrear: (id) => recordarAnulacion(turnoId, id),
    })
    await terminarAnulacion(r, { venta, empleado: emp, motivo })
  } catch {
    avisoAccion.value = 'No se pudo completar la anulación. Revisa la conexión e inténtalo de nuevo.'
  }
  olvidarAnulacion(turnoId)
}

// Si la página se recargó mientras se esperaba (o justo al aprobarse), se sigue donde quedó.
async function retomarAnulacion(turnoId) {
  const id = anulacionRecordada(turnoId)
  if (!id) return

  let a, venta
  try {
    const snap = await getDoc(doc(db, ...base, 'autorizaciones', id))
    a = snap.data({ serverTimestamps: 'estimate' })
    const ventaSnap = await getDoc(doc(db, ...base, 'ventas', a.ventaId))
    venta = { id: ventaSnap.id, ...ventaSnap.data() }
  } catch {
    // No se olvida: se podrá retomar al recargar de nuevo.
    avisoAccion.value = 'No se pudo retomar la anulación pendiente. Revisa la conexión y recarga la página.'
    return
  }

  try {
    if (venta.estado === 'completada') {
      const emp = { id: a.empleadoId, nombre: a.empleadoNombre } // quien la pidió
      let r = { estado: a.estado, id }
      if (a.estado === 'pendiente') {
        r = await esperarAutorizacion({
          id,
          perfil: auth.perfil,
          caja: caja.value,
          empleado: emp,
          texto: a.detalle.texto,
          ...textosDeAnulacion(venta, a.motivo),
          desde: msDe(a.createdAt),
        })
      } else if (a.estado === 'aprobada' && Date.now() - msDe(a.resueltoEn) >= VIGENCIA_MS) {
        r = { estado: 'caducada', id }
      }
      await terminarAnulacion(r, { venta, empleado: emp, motivo: a.motivo })
    }
  } catch {
    avisoAccion.value = 'No se pudo completar la anulación. Revisa la conexión e inténtalo de nuevo.'
  }
  olvidarAnulacion(turnoId)
}

watch(
  () => (caja.value ? turno.value?.id : null),
  (id) => {
    if (id) retomarAnulacion(id)
  },
)

const textosDeAnulacion = (venta, motivo) => ({
  titulo: `Anular la venta ${venta.numero}`,
  descripcion: `Total ${formatoCLP(venta.total)}. Motivo: ${motivo}`,
})

// Aplica (o informa) la respuesta del administrador.
async function terminarAnulacion(r, { venta, empleado: emp, motivo }) {
  if (r.estado === 'aprobada') {
    await registrarAnulacion({
      perfil: auth.perfil,
      caja: caja.value,
      empleado: emp,
      venta,
      autorizacionId: r.id,
      motivo,
    })
    avisoAccion.value = `La venta ${venta.numero} quedó anulada.`
  } else if (r.estado === 'rechazada') {
    avisoAccion.value = 'El administrador rechazó la anulación.'
  } else if (r.estado === 'vencida') {
    avisoAccion.value = 'La solicitud venció sin respuesta. Puedes pedirla de nuevo.'
  } else if (r.estado === 'error') {
    avisoAccion.value = 'No se pudo seguir la solicitud. Revisa la conexión.'
  } else if (r.estado === 'caducada') {
    avisoAccion.value = 'La aprobación venció antes de usarse: la venta no se anuló. Puedes pedirla de nuevo.'
  }
}

async function cancelarAnulacion() {
  if (!(await cancelarSolicitudAnulacion())) {
    avisoAccion.value = 'La solicitud no se pudo cancelar (quizás ya la habían respondido). La venta no se anuló.'
  }
}

async function salir() {
  if (bloqueadoPorCarro('cerrar sesión')) return
  await auth.cerrarSesion()
  router.replace('/login')
}
</script>

<template>
  <div class="app-caja">
    <header class="barra-caja">
      <div class="marca">
        <strong>{{ MARCA.nombre }}</strong>
        <span v-if="nombreLocal"> · {{ nombreLocal }}</span>
        <span v-if="caja"> · {{ caja.nombre }}</span>
      </div>

      <template v-if="turno && empleado">
        <span class="chip">
          Atiende: <strong>{{ empleado.nombre }}</strong>
          <small v-if="turno.abiertoEn" class="suave"> · desde {{ horaCorta(msDe(turno.abiertoEn)) }}</small>
        </span>
        <button class="secundario chico" @click="modal = { tipo: 'ventas' }">Ventas del turno</button>
        <button class="secundario chico" @click="modal = { tipo: 'efectivo' }">Retiro / ingreso</button>
        <button class="secundario chico" @click="abrirModal('cambiar')">Cambiar empleado</button>
        <button class="secundario chico" @click="abrirModal('cierre')">Cerrar turno</button>
      </template>

      <span v-if="!enLinea" class="insignia off">Sin conexión</span>
      <span
        v-if="ventasPendientesVisibles > 0"
        class="insignia off"
        role="status"
        title="Quedaron guardadas en este equipo y se enviarán solas al volver Internet. No cierres este navegador ni uses una ventana de incógnito."
      >
        {{ ventasPendientesVisibles }} {{ ventasPendientesVisibles === 1 ? 'venta' : 'ventas' }} sin enviar
      </span>
      <button class="secundario chico" @click="salir">Cerrar sesión</button>
    </header>

    <main class="contenido-caja">
      <p v-if="mensaje" class="error" role="alert">{{ mensaje }}</p>
      <p v-if="avisoCarro" class="aviso-caja" role="status">{{ avisoCarro }}</p>
      <p v-if="avisoAccion" class="aviso-caja" role="status">{{ avisoAccion }}</p>
      <p v-if="cargando">Cargando…</p>

      <p v-else-if="caja.activa === false" class="error" role="alert">
        Esta caja está desactivada. Habla con el administrador.
      </p>

      <AbrirTurno
        v-else-if="turno === null"
        :empleados="empleadosActivos"
        :procesando="abriendo"
        @abrir="abrirTurno"
      />

      <section v-else-if="!empleado" class="centro">
        <h2>Identifícate para continuar</h2>
        <PinPad :empleados="empleadosActivos" @identificado="elegirEmpleado" />
      </section>

      <PuntoDeVenta
        v-else
        ref="puntoDeVenta"
        :caja="caja"
        :turno="turno"
        :empleado="empleado"
        :productos="productos"
        :en-linea="enLinea"
        @vendido="alVender"
        @carro="(n) => (lineasEnCarro = n)"
      />
    </main>

    <!-- Ventanas -->
    <Ventana
      v-if="modal?.tipo === 'cambiar'"
      aria-labelledby="titulo-cambiar"
      cerrar-con-fondo
      @cerrar="modal = null"
    >
      <h2 id="titulo-cambiar" tabindex="-1" autofocus>Cambiar de empleado</h2>
      <p class="suave">El nuevo empleado ingresa su PIN.</p>
      <PinPad :empleados="empleadosActivos" @identificado="elegirEmpleado" />
      <div class="acciones">
        <button type="button" class="secundario" @click="modal = null">Cancelar</button>
      </div>
    </Ventana>

    <EfectivoModal
      v-if="modal?.tipo === 'efectivo' && turno && empleado"
      :turno="turno"
      :caja="caja"
      :empleado="empleado"
      @cerrar="modal = null"
    />

    <CierreModal
      v-if="modal?.tipo === 'cierre' && turno && empleado"
      :turno="turno"
      :caja="caja"
      :empleado="empleado"
      :resumen-ventas="resumenVentas"
      :resumen-movs="resumenMovs"
      :esperado="esperado"
      @cerrar="modal = null"
      @cerrado="alCerrarTurno"
    />

    <VentasTurnoModal
      v-if="modal?.tipo === 'ventas'"
      :ventas="ventasTurno"
      @ver="(v) => (modal = { tipo: 'comprobante', venta: v })"
      @anular="pedirAnulacion"
      @cerrar="modal = null"
    />

    <ComprobanteModal
      v-if="modal?.tipo === 'comprobante'"
      :venta="modal.venta"
      :nombre-local="nombreLocal"
      @cerrar="cerrarComprobante"
      @escanear="cerrarComprobante"
    />

    <PedirAutorizacionModal
      v-if="anularVenta"
      :titulo="`Anular la venta ${anularVenta.numero}`"
      :descripcion="`Total ${formatoCLP(anularVenta.total)}. Se devolverá el stock de los productos.`"
      @enviar="enviarAnulacion"
      @cerrar="anularVenta = null"
    />

    <SolicitudModal
      v-if="solicitudAnulacion"
      :titulo="solicitudAnulacion.titulo"
      :descripcion="solicitudAnulacion.descripcion"
      @cancelar="cancelarAnulacion"
    />
  </div>
</template>
