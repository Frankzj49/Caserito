import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
} from 'firebase/auth'
import { app, usarEmuladores } from './index'

// Crea una cuenta de Firebase Authentication SIN cerrar la sesión del administrador.
// Crear una cuenta con la conexión principal dejaría la sesión abierta como la cuenta
// nueva; por eso se usa una segunda conexión temporal solo para este paso.
export async function crearCuentaDeCaja(email, clave) {
  const appTemporal = initializeApp(app.options, `cuenta-temporal-${Date.now()}`)
  try {
    const authTemporal = getAuth(appTemporal)
    if (usarEmuladores) {
      connectAuthEmulator(authTemporal, 'http://127.0.0.1:9099', { disableWarnings: true })
    }
    const cred = await createUserWithEmailAndPassword(authTemporal, email, clave)
    const uid = cred.user.uid
    await signOut(authTemporal)
    return uid
  } finally {
    await deleteApp(appTemporal)
  }
}
