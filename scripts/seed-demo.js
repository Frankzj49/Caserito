// Carga o RESTAURA la demo pública: borra todo y vuelve a crear los datos ficticios.
// Solo funciona con la clave de servicio del proyecto "caserito-demo"; con la de
// cualquier otro proyecto se detiene antes de tocar nada.
//
// La clave se descarga desde la consola de Firebase y se guarda FUERA del repositorio.
// Su ruta se indica en la variable GOOGLE_APPLICATION_CREDENTIALS.
import { readFileSync } from 'node:fs'
import { initializeApp, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { cargarDatos, CLAVE_DEMO } from './datos-demo.js'

const PROYECTO_DEMO = 'caserito-demo'

const ruta = process.env.GOOGLE_APPLICATION_CREDENTIALS
if (!ruta) {
  console.error('Falta GOOGLE_APPLICATION_CREDENTIALS (ruta a la clave de servicio de la demo).')
  process.exit(1)
}
const clave = JSON.parse(readFileSync(ruta, 'utf8'))
if (clave.project_id !== PROYECTO_DEMO) {
  console.error(`La clave es del proyecto "${clave.project_id}". Este script solo toca "${PROYECTO_DEMO}".`)
  process.exit(1)
}

// Si quedaron variables de emulador en la terminal, se escribiría en el lugar equivocado.
delete process.env.FIRESTORE_EMULATOR_HOST
delete process.env.FIREBASE_AUTH_EMULATOR_HOST

initializeApp({ credential: cert(clave), projectId: PROYECTO_DEMO })
const auth = getAuth()
const db = getFirestore()

// 1) Borrar lo que dejaron los visitantes (datos y cuentas)
await db.recursiveDelete(db.collection('locales'))
await db.recursiveDelete(db.collection('usuarios'))
let pagina = await auth.listUsers(1000)
while (pagina.users.length) {
  const { failureCount } = await auth.deleteUsers(pagina.users.map((u) => u.uid))
  if (failureCount) throw new Error(`No se pudieron borrar ${failureCount} cuentas. Vuelve a ejecutar.`)
  pagina = await auth.listUsers(1000)
}

// 2) Crear todo de nuevo
await cargarDatos({ auth, db, FieldValue })

console.log(`Demo restaurada en ${PROYECTO_DEMO}.`)
console.log(`  admin@demo.test, caja1@demo.test, caja2@demo.test (contraseña ${CLAVE_DEMO})`)
console.log('  PIN: Ana Pérez = 1111, Luis Soto = 2222')
