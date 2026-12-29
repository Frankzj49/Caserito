import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from './auth'
import { textoCantidad } from '../utils/cantidad'
import { VIGENCIA_MS } from '../utils/autorizaciones'

const TIPOS_AUTORIZACION = {
  quitar_item: 'quitar un producto',
  descuento: 'descuento',
  cambio_precio: 'cambio de precio',
  anular_venta: 'anular una venta',
}

// Notificaciones del administrador:
//  - Actividad: hechos con hora, guardados en locales/{id}/actividad (últimos 50).
//  - Pendientes: estado actual (stock bajo, por regularizar, autorizaciones sin responder).
export const useNotificacionesStore = defineStore('notificaciones', () => {
  const auth = useAuthStore()

  const productos = ref([])
  const autorizaciones = ref([])
  const eventos = ref([])
  const error = ref('')
  const abierto = ref(false)
  const ultimaLectura = ref(0)
  const lecturaAlAbrir = ref(0)
  let cancelar = []

  // ---- Última vez que se abrió el panel (se guarda en este navegador) ----
  const claveLectura = () => `pos:lecturaNotificaciones:${auth.perfil?.uid}`

  function leerLectura() {
    try {
      return Number(localStorage.getItem(claveLectura())) || 0
    } catch {
      return 0
    }
  }

  function guardarLectura(ms) {
    ultimaLectura.value = ms
    try {
      localStorage.setItem(claveLectura(), String(ms))
    } catch {
      // Sin almacenamiento disponible: el contador se reinicia al recargar.
    }
  }

  // ---- Suscripciones ----
  function iniciar() {
    detener()
    const base = ['locales', auth.localId]

    ultimaLectura.value = leerLectura()
    // Primera vez en este navegador: lo anterior no se considera "nuevo".
    if (!ultimaLectura.value) guardarLectura(Date.now())

    const alFallar = () => {
      error.value = 'No se pudieron cargar las notificaciones.'
    }

    cancelar = [
      onSnapshot(
        collection(db, ...base, 'productos'),
        (snap) => {
          productos.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        },
        alFallar,
      ),
      onSnapshot(
        query(collection(db, ...base, 'autorizaciones'), where('estado', '==', 'pendiente')),
        (snap) => {
          autorizaciones.value = snap.docs.map((d) => {
            const x = d.data({ serverTimestamps: 'estimate' })
            return { id: d.id, ...x, ms: x.createdAt?.toMillis?.() ?? Date.now() }
          })
        },
        alFallar,
      ),
      onSnapshot(
        query(collection(db, ...base, 'actividad'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          eventos.value = snap.docs.map((d) => {
            const x = d.data({ serverTimestamps: 'estimate' })
            return { id: d.id, ...x, ms: x.createdAt?.toMillis?.() ?? Date.now() }
          })
        },
        alFallar,
      ),
    ]
  }

  function detener() {
    cancelar.forEach((c) => c())
    cancelar = []
  }

  // ---- Pendientes (estado actual) ----
  const pendientes = computed(() => {
    const lista = []
    const activos = productos.value.filter((p) => p.activo !== false)

    for (const p of activos.filter((x) => x.stock < 0)) {
      lista.push({
        id: `reg-${p.id}`,
        tipo: 'stock_descuadre',
        categoria: 'inventario',
        mensaje: `${p.nombre}: ${p.porPeso ? `${textoCantidad(-p.stock, true)} vendidos` : `${-p.stock} vendida(s)`} sin registro`,
      })
    }
    for (const p of activos.filter((x) => x.stock >= 0 && x.stock <= x.stockMinimo)) {
      lista.push({
        id: `bajo-${p.id}`,
        tipo: 'stock_bajo',
        categoria: 'inventario',
        mensaje: `${p.nombre}: quedan ${textoCantidad(p.stock, p.porPeso)} (mínimo ${textoCantidad(p.stockMinimo, p.porPeso)})`,
      })
    }
    for (const a of autorizaciones.value) {
      if (Date.now() - a.ms >= VIGENCIA_MS) continue // vencida: la caja ya no la espera
      lista.push({
        id: `aut-${a.id}`,
        tipo: 'autorizacion_solicitada',
        categoria: 'autorizaciones',
        mensaje: `${a.cajaNombre ?? 'Caja'}: ${a.detalle?.texto ?? TIPOS_AUTORIZACION[a.tipo] ?? 'solicitud'}`,
        ms: a.ms,
      })
    }
    return lista
  })

  // ---- Eventos nuevos (no cuenta lo que hizo la propia persona) ----
  const nuevos = computed(() =>
    eventos.value.filter((e) => e.ms > ultimaLectura.value && e.uid !== auth.perfil?.uid),
  )

  const contador = computed(() => pendientes.value.length + nuevos.value.length)

  // Mientras el panel está abierto, resalta lo que llegó después de la última lectura.
  const esNuevo = (e) =>
    abierto.value && e.ms > lecturaAlAbrir.value && e.uid !== auth.perfil?.uid

  function abrir() {
    lecturaAlAbrir.value = ultimaLectura.value
    abierto.value = true
    guardarLectura(Date.now())
  }

  function cerrar() {
    abierto.value = false
    guardarLectura(Date.now())
  }

  return {
    eventos,
    pendientes,
    nuevos,
    contador,
    error,
    abierto,
    esNuevo,
    iniciar,
    detener,
    abrir,
    cerrar,
  }
})
