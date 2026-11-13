import { onMounted, onUnmounted, ref } from 'vue'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from '../stores/auth'

// Escucha en tiempo real una colección del local actual (locales/{localId}/{nombre}).
// Se desuscribe sola al salir de la pantalla. La caché local persistente de
// Firestore evita releer todo en cada recarga.
export function useColeccion(nombre) {
  const auth = useAuthStore()
  const items = ref([])
  const cargando = ref(true)
  const error = ref('')
  let cancelar = null

  onMounted(() => {
    cancelar = onSnapshot(
      collection(db, 'locales', auth.localId, nombre),
      (snap) => {
        items.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        cargando.value = false
      },
      () => {
        error.value = 'No se pudo leer la información.'
        cargando.value = false
      },
    )
  })

  onUnmounted(() => cancelar?.())

  return { items, cargando, error }
}
