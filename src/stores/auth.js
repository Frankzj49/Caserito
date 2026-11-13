import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'

// Sesión y perfil del usuario.
// El perfil (local, rol y estado) se lee de usuarios/{uid}; las reglas de
// Firestore son las que realmente protegen los datos, esto solo guía la interfaz.
export const useAuthStore = defineStore('auth', () => {
  const usuario = ref(null)
  const perfil = ref(null)
  const listo = ref(false)
  const error = ref('')

  const rol = computed(() => perfil.value?.rol ?? null)
  const localId = computed(() => perfil.value?.localId ?? null)

  // Promesa que se resuelve cuando ya se conoce el estado inicial de la sesión.
  let resolverListo
  const promesaListo = new Promise((resolve) => {
    resolverListo = resolve
  })
  const esperarListo = () => promesaListo

  // Evita leer el perfil dos veces para la misma cuenta (inicio de sesión + listener).
  let pendiente = null

  function cargarPerfil(user) {
    if (pendiente && pendiente.uid === user.uid) return pendiente.promesa

    const promesa = (async () => {
      const snap = await getDoc(doc(db, 'usuarios', user.uid))
      const datos = snap.exists() ? snap.data() : null
      const valido = datos && datos.activo === true && ['admin', 'caja'].includes(datos.rol)
      if (!valido) {
        await signOut(auth)
        throw new Error('perfil-invalido')
      }
      usuario.value = user
      perfil.value = { uid: user.uid, ...datos }
      return perfil.value
    })()

    pendiente = { uid: user.uid, promesa }
    promesa.catch(() => {
      pendiente = null
    })
    return promesa
  }

  onAuthStateChanged(auth, async (user) => {
    try {
      if (!user) {
        usuario.value = null
        perfil.value = null
        pendiente = null
      } else {
        await cargarPerfil(user)
      }
    } catch {
      // Perfil inexistente o desactivado: ya se cerró la sesión.
    } finally {
      listo.value = true
      resolverListo()
    }
  })

  function mensajeDeError(e) {
    if (e?.message === 'perfil-invalido') {
      return 'Tu cuenta no está habilitada. Contacta al administrador.'
    }
    switch (e?.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
      case 'auth/invalid-email':
        // Mismo mensaje para todos: no revela si el correo existe.
        return 'Correo o contraseña incorrectos.'
      case 'auth/too-many-requests':
        return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
      case 'auth/network-request-failed':
        return 'No hay conexión con el servidor.'
      default:
        return 'No se pudo iniciar sesión.'
    }
  }

  async function iniciarSesion(email, clave) {
    error.value = ''
    try {
      const cred = await signInWithEmailAndPassword(auth, email, clave)
      await cargarPerfil(cred.user)
      return perfil.value
    } catch (e) {
      error.value = mensajeDeError(e)
      return null
    }
  }

  async function cerrarSesion() {
    await signOut(auth)
  }

  return { usuario, perfil, listo, error, rol, localId, esperarListo, iniciarSesion, cerrarSesion }
})
