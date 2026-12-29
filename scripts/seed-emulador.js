// Datos de ejemplo para el DEMO nuevo (local ficticio).
// IMPORTANTE: este script SOLO habla con los emuladores locales.
// Requiere los emuladores corriendo: npm run emulators
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { pbkdf2Sync, randomBytes } from 'node:crypto'

// Se fuerzan los emuladores: así el script nunca puede escribir en el proyecto real.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'

initializeApp({ projectId: 'proyecto-pos-core' })
const auth = getAuth()
const db = getFirestore()

const LOCAL_ID = 'local-demo'
const CLAVE_DEMO = 'Demo1234!' // solo para el emulador

// PIN con PBKDF2-SHA256 (100.000 iteraciones). La app debe usar los mismos parámetros.
function hashPin(pin, sal) {
  return pbkdf2Sync(pin, sal, 100_000, 32, 'sha256').toString('hex')
}

async function crearCuenta(uid, email, nombre) {
  try {
    await auth.getUser(uid)
  } catch {
    await auth.createUser({ uid, email, password: CLAVE_DEMO, displayName: nombre })
  }
}

const base = db.collection('locales').doc(LOCAL_ID)
const lote = db.batch()

// ---- Cuentas
await crearCuenta('admin-demo', 'admin@demo.test', 'Administrador Demo')
await crearCuenta('caja-demo-1', 'caja1@demo.test', 'Caja 1')
await crearCuenta('caja-demo-2', 'caja2@demo.test', 'Caja 2')

// ---- Local, perfiles y cajas
lote.set(base, { nombre: 'Minimarket Demo', creado: FieldValue.serverTimestamp() })
lote.set(db.collection('usuarios').doc('admin-demo'), {
  localId: LOCAL_ID, rol: 'admin', nombre: 'Administrador Demo', activo: true,
})
lote.set(db.collection('usuarios').doc('caja-demo-1'), {
  localId: LOCAL_ID, rol: 'caja', cajaId: 'caja-1', nombre: 'Caja 1', activo: true,
})
lote.set(db.collection('usuarios').doc('caja-demo-2'), {
  localId: LOCAL_ID, rol: 'caja', cajaId: 'caja-2', nombre: 'Caja 2', activo: true,
})
lote.set(base.collection('cajas').doc('caja-1'), {
  nombre: 'Caja 1', prefijo: 'C1', uid: 'caja-demo-1', emailAcceso: 'caja1@demo.test', activa: true, secuenciaVenta: 0,
})
lote.set(base.collection('cajas').doc('caja-2'), {
  nombre: 'Caja 2', prefijo: 'C2', uid: 'caja-demo-2', emailAcceso: 'caja2@demo.test', activa: true, secuenciaVenta: 0,
})

// ---- Empleados (PIN 1111 y 2222)
for (const [id, nombre, pin] of [['emp-ana', 'Ana Pérez', '1111'], ['emp-luis', 'Luis Soto', '2222']]) {
  const sal = randomBytes(16).toString('hex')
  lote.set(base.collection('empleados').doc(id), {
    nombre, pinSalt: sal, pinHash: hashPin(pin, sal), activo: true,
  })
}

// ---- Categorías y proveedores
const categorias = {
  bebidas: 'Bebidas', abarrotes: 'Abarrotes', lacteos: 'Lácteos', aseo: 'Aseo', panaderia: 'Panadería',
}
for (const [id, nombre] of Object.entries(categorias)) {
  lote.set(base.collection('categorias').doc(id), { nombre })
}
lote.set(base.collection('proveedores').doc('prov-distribuidora'), {
  nombre: 'Distribuidora Demo', telefono: '+56911111111', email: null,
})
lote.set(base.collection('proveedores').doc('prov-lacteos'), {
  nombre: 'Lácteos Demo', telefono: '+56922222222', email: null,
})

// ---- Productos (precios en pesos chilenos, enteros, IVA incluido)
// [id, nombre, códigos, precio, stock, stockMínimo, categoría, proveedor, porPeso]
// Con porPeso, el precio es por kilo y el stock va en gramos.
const productos = [
  ['p-01', 'Bebida cola 1,5 L', ['7800000000011'], 1800, 24, 6, 'bebidas', 'prov-distribuidora'],
  ['p-02', 'Agua mineral 500 ml', ['7800000000028'], 700, 40, 10, 'bebidas', 'prov-distribuidora'],
  ['p-03', 'Arroz grado 1 1 kg', ['7800000000035'], 1500, 18, 5, 'abarrotes', 'prov-distribuidora'],
  ['p-04', 'Fideos espagueti 400 g', ['7800000000042'], 900, 30, 8, 'abarrotes', 'prov-distribuidora'],
  ['p-05', 'Aceite vegetal 900 ml', ['7800000000059'], 2800, 12, 4, 'abarrotes', 'prov-distribuidora'],
  ['p-06', 'Azúcar 1 kg', ['7800000000066'], 1300, 15, 5, 'abarrotes', 'prov-distribuidora'],
  ['p-07', 'Sal de mesa 1 kg', ['7800000000073'], 700, 20, 5, 'abarrotes', 'prov-distribuidora'],
  ['p-08', 'Galletas de vainilla', ['7800000000080'], 800, -2, 6, 'abarrotes', 'prov-distribuidora'], // stock negativo (demo de alerta)
  ['p-09', 'Atún en lata 170 g', ['7800000000097'], 1700, 22, 6, 'abarrotes', 'prov-distribuidora'],
  ['p-10', 'Té negro 20 bolsitas', ['7800000000103'], 1400, 9, 4, 'abarrotes', 'prov-distribuidora'],
  ['p-11', 'Leche entera 1 L', ['7800000000110'], 1100, 36, 12, 'lacteos', 'prov-lacteos'],
  ['p-12', 'Yogurt frutilla 150 g', ['7800000000127'], 600, 3, 5, 'lacteos', 'prov-lacteos'], // stock bajo (demo de alerta)
  ['p-13', 'Huevos docena', ['7800000000134'], 3500, 14, 4, 'lacteos', 'prov-lacteos'],
  ['p-14', 'Detergente líquido 1 L', ['7800000000141'], 4200, 8, 3, 'aseo', 'prov-distribuidora'],
  ['p-15', 'Papel higiénico 4 rollos', ['7800000000158'], 2900, 16, 5, 'aseo', 'prov-distribuidora'],
  ['p-16', 'Pan de molde', ['7800000000165'], 2200, 10, 4, 'panaderia', 'prov-distribuidora'],
  // Productos sin código de barras: llevan un código interno
  ['p-17', 'Pan batido (unidad)', ['INT-000001'], 300, 60, 20, 'panaderia', null],
  ['p-18', 'Fruta de la estación', ['INT-000002'], 1800, 12000, 4000, 'abarrotes', null, true],
]
for (const [id, nombre, codigos, precio, stock, stockMinimo, categoriaId, proveedorId, porPeso = false] of productos) {
  lote.set(base.collection('productos').doc(id), {
    nombre, codigos, precio, stock, stockMinimo, categoriaId, proveedorId, porPeso, activo: true,
  })
}

await lote.commit()

console.log('Datos de ejemplo cargados en los emuladores.')
console.log(`  Local: ${LOCAL_ID}`)
console.log('  Administrador: admin@demo.test')
console.log('  Cajas:         caja1@demo.test y caja2@demo.test')
console.log(`  Contraseña de todas las cuentas: ${CLAVE_DEMO}`)
console.log('  PIN de empleados: Ana Pérez = 1111, Luis Soto = 2222')
