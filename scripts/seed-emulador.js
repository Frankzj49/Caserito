// Datos de ejemplo para el DEMO nuevo (local ficticio).
// IMPORTANTE: este script SOLO habla con los emuladores locales.
// Requiere los emuladores corriendo: npm run emulators
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { cargarDatos, CLAVE_DEMO } from './datos-demo.js'

// Se fuerzan los emuladores: así el script nunca puede escribir en el proyecto real.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'

initializeApp({ projectId: 'proyecto-pos-core' })
const auth = getAuth()
const db = getFirestore()

const localId = await cargarDatos({ auth, db, FieldValue })

console.log('Datos de ejemplo cargados en los emuladores.')
console.log(`  Local: ${localId}`)
console.log('  Administrador: admin@demo.test')
console.log('  Cajas:         caja1@demo.test y caja2@demo.test')
console.log(`  Contraseña de todas las cuentas: ${CLAVE_DEMO}`)
console.log('  PIN de empleados: Ana Pérez = 1111, Luis Soto = 2222')
