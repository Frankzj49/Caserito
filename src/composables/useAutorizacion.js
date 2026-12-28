import { onUnmounted, ref } from 'vue'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { VIGENCIA_MS, cancelarAutorizacion, solicitarAutorizacion } from '../utils/autorizaciones'

// Pide una autorización y espera la respuesta del administrador en tiempo real.
// `pedir(...)` devuelve { estado: 'aprobada' | 'rechazada' | 'cancelada' | 'vencida' | 'error', id }.
// `alCrear(id)` (opcional) se llama apenas la solicitud queda guardada.
// `esperar(...)` retoma una solicitud que ya existe (por ejemplo, después de recargar la página).
// Mientras se espera, `solicitud` tiene { id, titulo, descripcion } (para mostrar la ventana de espera).
export function useAutorizacion() {
  const solicitud = ref(null)
  let actual = null // datos de la solicitud en espera, para poder cancelarla
  let terminar = null
  let cancelarEscucha = null
  let temporizador = null

  function limpiar() {
    cancelarEscucha?.()
    cancelarEscucha = null
    clearTimeout(temporizador)
    temporizador = null
    solicitud.value = null
    actual = null
    terminar = null
  }

  async function pedir({ titulo, descripcion, alCrear, ...datos }) {
    const id = await solicitarAutorizacion(datos)
    alCrear?.(id)
    const { perfil, caja, empleado, detalle } = datos
    return esperar({ id, perfil, caja, empleado, texto: detalle.texto, titulo, descripcion })
  }

  // `desde` es la hora de la solicitud: retomarla no reinicia los 10 minutos.
  function esperar({ id, perfil, caja, empleado, texto, titulo, descripcion, desde = Date.now() }) {
    return new Promise((resolver) => {
      terminar = (resultado) => {
        limpiar()
        resolver(resultado)
      }
      actual = { id, perfil, caja, empleado, texto }
      solicitud.value = { id, titulo, descripcion }

      cancelarEscucha = onSnapshot(
        doc(db, 'locales', perfil.localId, 'autorizaciones', id),
        (snap) => {
          const a = snap.data()
          if (!a) return
          if (a.estado === 'aprobada') terminar?.({ estado: 'aprobada', id })
          else if (a.estado === 'rechazada') terminar?.({ estado: 'rechazada', id })
          else if (a.estado === 'cancelada') terminar?.({ estado: 'cancelada', id })
        },
        () => terminar?.({ estado: 'error', id }),
      )

      const restante = Math.max(0, desde + VIGENCIA_MS - Date.now())
      temporizador = setTimeout(() => terminar?.({ estado: 'vencida', id }), restante)
    })
  }

  // Deja de esperar de inmediato y marca la solicitud como cancelada.
  // Devuelve false si no se pudo marcar (lo normal: el administrador respondió antes).
  // En ese caso la respuesta tampoco se aplica: el cajero ya había desistido.
  async function cancelar() {
    if (!actual) return true
    const datos = actual
    terminar?.({ estado: 'cancelada', id: datos.id })
    try {
      await cancelarAutorizacion(datos)
      return true
    } catch {
      return false
    }
  }

  onUnmounted(limpiar)

  return { solicitud, pedir, esperar, cancelar }
}
