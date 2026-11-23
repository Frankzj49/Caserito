import { onUnmounted, ref } from 'vue'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { VIGENCIA_MS, solicitarAutorizacion } from '../utils/autorizaciones'

// Pide una autorización y espera la respuesta del administrador en tiempo real.
// `pedir(...)` devuelve { estado: 'aprobada' | 'rechazada' | 'cancelada' | 'vencida' | 'error', id }.
// Mientras se espera, `solicitud` tiene { id, titulo, descripcion } (para mostrar la ventana de espera).
export function useAutorizacion() {
  const solicitud = ref(null)
  let terminar = null
  let cancelarEscucha = null
  let temporizador = null

  function limpiar() {
    cancelarEscucha?.()
    cancelarEscucha = null
    clearTimeout(temporizador)
    temporizador = null
    solicitud.value = null
    terminar = null
  }

  async function pedir({ titulo, descripcion, ...datos }) {
    const id = await solicitarAutorizacion(datos)
    return new Promise((resolver) => {
      terminar = (resultado) => {
        limpiar()
        resolver(resultado)
      }
      solicitud.value = { id, titulo, descripcion }

      cancelarEscucha = onSnapshot(
        doc(db, 'locales', datos.perfil.localId, 'autorizaciones', id),
        (snap) => {
          const a = snap.data()
          if (!a) return
          if (a.estado === 'aprobada') terminar?.({ estado: 'aprobada', id })
          else if (a.estado === 'rechazada') terminar?.({ estado: 'rechazada', id })
        },
        () => terminar?.({ estado: 'error', id }),
      )

      temporizador = setTimeout(() => terminar?.({ estado: 'vencida', id }), VIGENCIA_MS)
    })
  }

  function cancelar() {
    terminar?.({ estado: 'cancelada' })
  }

  onUnmounted(limpiar)

  return { solicitud, pedir, cancelar }
}
