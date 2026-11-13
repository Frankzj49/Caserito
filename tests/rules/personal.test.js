import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing'
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'

// Proyecto de prueba propio para no chocar con las otras pruebas de reglas.
let env
const como = (uid) => env.authenticatedContext(uid).firestore()
const dias = (n) => Timestamp.fromMillis(Date.now() + n * 24 * 60 * 60 * 1000)

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pos-core-test-personal',
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const datos = [
      ['usuarios/admin1', { localId: 'L1', rol: 'admin', activo: true, nombre: 'Admin L1' }],
      ['usuarios/caja1', { localId: 'L1', rol: 'caja', cajaId: 'c1', activo: true, nombre: 'Caja 1' }],
      ['usuarios/admin2', { localId: 'L2', rol: 'admin', activo: true, nombre: 'Admin L2' }],
      ['locales/L1', { nombre: 'Local 1' }],
      ['locales/L2', { nombre: 'Local 2' }],
      ['locales/L1/cajas/c1', { nombre: 'Caja 1', prefijo: 'C1', uid: 'caja1', activa: true, secuenciaVenta: 5 }],
      ['locales/L1/empleados/e1', { nombre: 'Ana', pinHash: 'x', pinSalt: 'y', activo: true }],
      ['locales/L1/productos/p1', { nombre: 'Bebida', precio: 1000, stock: 10, stockMinimo: 5, codigos: ['111'] }],
    ]
    for (const [ruta, contenido] of datos) await setDoc(doc(db, ruta), contenido)
  })
})

const actividad = (extra = {}) => ({
  tipo: 'caja_creada',
  categoria: 'personal',
  mensaje: 'Caja creada: Caja 2 (C2)',
  uid: 'admin1',
  autor: 'Admin L1',
  createdAt: serverTimestamp(),
  expiraEn: dias(30),
  ...extra,
})

describe('Cajas', () => {
  it('el administrador crea una caja con su cuenta y su aviso en un solo lote', async () => {
    const db = como('admin1')
    const lote = writeBatch(db)
    lote.set(doc(db, 'locales/L1/cajas/c2'), {
      nombre: 'Caja 2', prefijo: 'C2', uid: 'cuentaNueva', emailAcceso: 'c2@caja.invalid',
      activa: true, secuenciaVenta: 0,
    })
    lote.set(doc(db, 'usuarios/cuentaNueva'), {
      localId: 'L1', rol: 'caja', cajaId: 'c2', nombre: 'Caja 2', activo: true,
    })
    lote.set(doc(db, 'locales/L1/actividad/a1'), actividad())
    await assertSucceeds(lote.commit())
  })

  it('el administrador de otro local NO crea cajas en este local', async () => {
    await assertFails(
      setDoc(doc(como('admin2'), 'locales/L1/cajas/c2'), { nombre: 'X', prefijo: 'C2', activa: true, secuenciaVenta: 0 }),
    )
  })

  it('las cajas NO se pueden borrar', async () => {
    await assertFails(deleteDoc(doc(como('admin1'), 'locales/L1/cajas/c1')))
  })

  it('la caja solo puede avanzar su contador de ventas de 1 en 1', async () => {
    await assertSucceeds(updateDoc(doc(como('caja1'), 'locales/L1/cajas/c1'), { secuenciaVenta: 6 }))
    await assertFails(updateDoc(doc(como('caja1'), 'locales/L1/cajas/c1'), { secuenciaVenta: 9 }))
  })

  it('la caja NO cambia el nombre ni el prefijo de su caja', async () => {
    await assertFails(updateDoc(doc(como('caja1'), 'locales/L1/cajas/c1'), { prefijo: 'C9' }))
    await assertFails(updateDoc(doc(como('caja1'), 'locales/L1/cajas/c1'), { nombre: 'Otra' }))
  })

  it('el administrador desactiva una caja y esa cuenta pierde el acceso al instante', async () => {
    const db = como('admin1')
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales/L1/cajas/c1'), { activa: false })
    lote.update(doc(db, 'usuarios/caja1'), { activo: false })
    await assertSucceeds(lote.commit())
    await assertFails(getDoc(doc(como('caja1'), 'locales/L1/productos/p1')))
  })

  it('al restablecer el acceso, la cuenta nueva funciona y la anterior no', async () => {
    const db = como('admin1')
    const lote = writeBatch(db)
    lote.set(doc(db, 'usuarios/cuentaNueva'), {
      localId: 'L1', rol: 'caja', cajaId: 'c1', nombre: 'Caja 1', activo: true,
    })
    lote.update(doc(db, 'usuarios/caja1'), { activo: false })
    lote.update(doc(db, 'locales/L1/cajas/c1'), { uid: 'cuentaNueva', emailAcceso: 'nuevo@caja.invalid' })
    await assertSucceeds(lote.commit())

    await assertSucceeds(getDoc(doc(como('cuentaNueva'), 'locales/L1/productos/p1')))
    await assertSucceeds(getDoc(doc(como('cuentaNueva'), 'locales/L1/cajas/c1')))
    await assertFails(getDoc(doc(como('caja1'), 'locales/L1/productos/p1')))
  })

  it('el administrador puede consultar si una caja tiene un turno abierto', async () => {
    await assertSucceeds(
      getDocs(
        query(
          collection(como('admin1'), 'locales/L1/turnos'),
          where('cajaId', '==', 'c1'),
          where('estado', '==', 'abierto'),
          limit(1),
        ),
      ),
    )
  })
})

describe('Empleados', () => {
  const nuevo = { nombre: 'Luis', pinHash: 'h', pinSalt: 's', activo: true }

  it('el administrador crea un empleado y cambia su PIN', async () => {
    const db = como('admin1')
    await assertSucceeds(setDoc(doc(db, 'locales/L1/empleados/e2'), nuevo))
    await assertSucceeds(updateDoc(doc(db, 'locales/L1/empleados/e2'), { pinHash: 'h2', pinSalt: 's2' }))
  })

  it('el administrador desactiva y reactiva a un empleado', async () => {
    const db = como('admin1')
    await assertSucceeds(updateDoc(doc(db, 'locales/L1/empleados/e1'), { activo: false }))
    await assertSucceeds(updateDoc(doc(db, 'locales/L1/empleados/e1'), { activo: true, pinHash: 'n', pinSalt: 'm' }))
  })

  it('los empleados NO se pueden borrar', async () => {
    await assertFails(deleteDoc(doc(como('admin1'), 'locales/L1/empleados/e1')))
  })

  it('la caja NO crea, edita ni borra empleados', async () => {
    const db = como('caja1')
    await assertFails(setDoc(doc(db, 'locales/L1/empleados/e2'), nuevo))
    await assertFails(updateDoc(doc(db, 'locales/L1/empleados/e1'), { activo: false }))
    await assertFails(deleteDoc(doc(db, 'locales/L1/empleados/e1')))
  })

  it('el administrador de otro local NO toca los empleados de este local', async () => {
    await assertFails(updateDoc(doc(como('admin2'), 'locales/L1/empleados/e1'), { activo: false }))
  })
})
