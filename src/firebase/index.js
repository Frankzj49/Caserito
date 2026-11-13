// Inicialización única de Firebase para toda la aplicación.
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from 'firebase/firestore'

const env = import.meta.env
const usarEmuladores = env.VITE_USE_EMULATORS === 'true'

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

// Con el proyecto real es obligatorio tener la configuración completa.
if (!usarEmuladores && !firebaseConfig.apiKey) {
  throw new Error(
    'Falta la configuración de Firebase. Copia .env.example como .env.local y completa los valores.',
  )
}

export const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)

// La caché local persistente evita releer todo el catálogo en cada recarga
// (reduce las lecturas de Firestore y prepara el modo sin conexión futuro).
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

if (usarEmuladores) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

export { usarEmuladores }
