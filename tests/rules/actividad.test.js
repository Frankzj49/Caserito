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
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'

// Proyecto de prueba propio para no chocar con las otras pruebas de reglas.
let env
const como = (uid) => env.authenticatedContext(uid).firestore()
const dias = (n) => Timestamp.fromMillis(Date.now() + n * 24 * 60 * 60 * 1000)

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pos-core-test-actividad',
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
    ]
    for (const [ruta, contenido] of datos) await setDoc(doc(db, ruta), contenido)
  })
})

function evento(uid = 'admin1', extra = {}) {
  return {
    tipo: 'producto_creado',
    categoria: 'productos',
    mensaje: 'Producto registrado: Café',
    uid,
    autor: 'Admin L1',
    createdAt: serverTimestamp(),
    expiraEn: dias(30),
    ...extra,
  }
}

describe('Registro de actividad: creación', () => {
  it('el administrador crea un evento válido', async () => {
    await assertSucceeds(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento()))
  })

  it('la caja crea un evento con su propia caja', async () => {
    await assertSucceeds(
      setDoc(doc(como('caja1'), 'locales/L1/actividad/e1'), evento('caja1', { categoria: 'ventas', tipo: 'venta_registrada', cajaId: 'c1' })),
    )
  })

  it('la caja NO crea un evento sin indicar su caja', async () => {
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/actividad/e1'), evento('caja1')))
  })

  it('la caja NO crea un evento a nombre de otra caja', async () => {
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/actividad/e1'), evento('caja1', { cajaId: 'c2' })))
  })

  it('un evento con el uid de otra persona se rechaza', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento('otra-persona')))
  })

  it('un evento con hora del cliente (no del servidor) se rechaza', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento('admin1', { createdAt: new Date() })))
  })

  it('una categoría inexistente se rechaza', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento('admin1', { categoria: 'otra' })))
  })

  it('un campo adicional se rechaza', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento('admin1', { extra: 'x' })))
  })

  it('un mensaje vacío o demasiado largo se rechaza', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento('admin1', { mensaje: '' })))
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e2'), evento('admin1', { mensaje: 'x'.repeat(201) })))
  })

  it('una expiración en el pasado o muy lejana se rechaza', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento('admin1', { expiraEn: dias(-1) })))
    await assertFails(setDoc(doc(como('admin1'), 'locales/L1/actividad/e2'), evento('admin1', { expiraEn: dias(400) })))
  })

  it('no se crean eventos en otro local', async () => {
    await assertFails(setDoc(doc(como('admin1'), 'locales/L2/actividad/e1'), evento()))
  })

  it('un evento puede ir en el mismo lote que la acción que lo origina', async () => {
    const db = como('admin1')
    const lote = writeBatch(db)
    lote.set(doc(db, 'locales/L1/productos/p9'), {
      nombre: 'Café', precio: 3000, stock: 5, stockMinimo: 2, codigos: ['INT-000001'], activo: true,
    })
    lote.set(doc(db, 'locales/L1/actividad/e9'), evento())
    await assertSucceeds(lote.commit())
  })
})

describe('Registro de actividad: lectura y cambios', () => {
  it('el administrador lee y ordena la actividad de su local', async () => {
    await assertSucceeds(
      getDocs(query(collection(como('admin1'), 'locales/L1/actividad'), orderBy('createdAt', 'desc'), limit(50))),
    )
  })

  it('la caja NO lee la actividad', async () => {
    await assertFails(getDocs(collection(como('caja1'), 'locales/L1/actividad')))
  })

  it('el administrador de otro local NO lee la actividad', async () => {
    await assertFails(getDocs(collection(como('admin2'), 'locales/L1/actividad')))
  })

  it('un evento no se puede editar ni borrar', async () => {
    await setDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), evento())
    await assertFails(updateDoc(doc(como('admin1'), 'locales/L1/actividad/e1'), { mensaje: 'cambiado' }))
    await assertFails(deleteDoc(doc(como('admin1'), 'locales/L1/actividad/e1')))
  })
})
