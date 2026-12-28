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
  doc,
  getDoc,
  getDocs,
  increment,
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
const haceMinutos = (n) => Timestamp.fromMillis(Date.now() - n * 60 * 1000)

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pos-core-test-autorizaciones',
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
      ['usuarios/admin2', { localId: 'L2', rol: 'admin', activo: true, nombre: 'Admin L2' }],
      ['usuarios/caja1', { localId: 'L1', rol: 'caja', cajaId: 'c1', activo: true, nombre: 'Caja 1' }],
      ['usuarios/caja1b', { localId: 'L1', rol: 'caja', cajaId: 'c2', activo: true, nombre: 'Caja 2' }],
      ['locales/L1', { nombre: 'Local 1' }],
      ['locales/L1/cajas/c1', { nombre: 'Caja 1', prefijo: 'C1', secuenciaVenta: 1, activa: true }],
      ['locales/L1/cajas/c2', { nombre: 'Caja 2', prefijo: 'C2', secuenciaVenta: 0, activa: true }],
      ['locales/L1/turnos/t1', { cajaId: 'c1', estado: 'abierto', montoInicial: 20000 }],
      ['locales/L1/productos/p1', { nombre: 'Bebida', precio: 1000, stock: 8, stockMinimo: 5, codigos: ['111'] }],
      [
        'locales/L1/ventas/v1',
        {
          numero: 'C1-0001', secuencia: 1, cajaId: 'c1', turnoId: 't1', empleadoId: 'e1',
          estado: 'completada', metodoPago: 'efectivo', total: 2000, neto: 1681, iva: 319,
          items: [{ productoId: 'p1', nombre: 'Bebida', cantidad: 2, precio: 1000, subtotal: 2000 }],
        },
      ],
    ]
    for (const [ruta, contenido] of datos) await setDoc(doc(db, ruta), contenido)
  })
})

async function crearAutorizacion(id, extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `locales/L1/autorizaciones/${id}`), {
      tipo: 'anular_venta', cajaId: 'c1', ventaId: 'v1', estado: 'aprobada',
      resueltoPor: 'admin1', resueltoEn: Timestamp.fromMillis(Date.now()), ...extra,
    })
  })
}

// Anulación como la hará la aplicación: un solo lote
function anular(db, autorizacionId) {
  const lote = writeBatch(db)
  lote.update(doc(db, 'locales/L1/ventas/v1'), {
    estado: 'anulada',
    anulacion: { autorizacionId, motivo: 'error de digitación', empleadoId: 'e1', empleadoNombre: 'Ana' },
  })
  lote.update(doc(db, 'locales/L1/productos/p1'), { stock: increment(2), ultimaVentaId: 'v1' })
  lote.set(doc(db, 'locales/L1/movimientos/m-anul'), {
    tipo: 'anulacion', productoId: 'p1', cajaId: 'c1', delta: 2, ventaId: 'v1', createdAt: serverTimestamp(),
  })
  return lote.commit()
}

describe('Vigencia de la aprobación y turno al anular', () => {
  it('una aprobación reciente permite anular la venta', async () => {
    await crearAutorizacion('a1')
    await assertSucceeds(anular(como('caja1'), 'a1'))
  })

  it('una aprobación de hace más de 10 minutos ya no sirve', async () => {
    await crearAutorizacion('a1', { resueltoEn: haceMinutos(11) })
    await assertFails(anular(como('caja1'), 'a1'))
  })

  it('una aprobación de hace 5 minutos todavía sirve', async () => {
    await crearAutorizacion('a1', { resueltoEn: haceMinutos(5) })
    await assertSucceeds(anular(como('caja1'), 'a1'))
  })

  it('no se puede anular una venta de un turno ya cerrado', async () => {
    await crearAutorizacion('a1')
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'locales/L1/turnos/t1'), { estado: 'cerrado' })
    })
    await assertFails(anular(como('caja1'), 'a1'))
  })

  it('una aprobación dada a otra caja no sirve', async () => {
    await crearAutorizacion('a1', { cajaId: 'c2' })
    await assertFails(anular(como('caja1'), 'a1'))
  })

  it('una aprobación sin fecha de resolución no sirve', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'locales/L1/autorizaciones/a1'), {
        tipo: 'anular_venta', cajaId: 'c1', ventaId: 'v1', estado: 'aprobada',
      })
    })
    await assertFails(anular(como('caja1'), 'a1'))
  })
})

describe('Solicitudes de la caja', () => {
  const solicitud = (tipo, extra = {}) => ({
    tipo, cajaId: 'c1', cajaNombre: 'Caja 1', empleadoId: 'e1', empleadoNombre: 'Ana',
    estado: 'pendiente', motivo: 'el cliente lo pidió', detalle: { texto: 'detalle de prueba' },
    createdAt: serverTimestamp(), ...extra,
  })

  it('la caja pide quitar un producto, un descuento, un cambio de precio y anular una venta', async () => {
    const db = como('caja1')
    await assertSucceeds(setDoc(doc(db, 'locales/L1/autorizaciones/s1'), solicitud('quitar_item')))
    await assertSucceeds(setDoc(doc(db, 'locales/L1/autorizaciones/s2'), solicitud('descuento')))
    await assertSucceeds(setDoc(doc(db, 'locales/L1/autorizaciones/s3'), solicitud('cambio_precio')))
    await assertSucceeds(setDoc(doc(db, 'locales/L1/autorizaciones/s4'), solicitud('anular_venta', { ventaId: 'v1' })))
  })

  it('la caja lee su propia solicitud y no la de otra caja', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), solicitud('descuento'))
    await assertSucceeds(getDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1')))
    await assertFails(getDoc(doc(como('caja1b'), 'locales/L1/autorizaciones/s1')))
  })

  it('el administrador lista las solicitudes de su local ordenadas por fecha', async () => {
    await assertSucceeds(
      getDocs(query(collection(como('admin1'), 'locales/L1/autorizaciones'), orderBy('createdAt', 'desc'), limit(60))),
    )
    await assertFails(getDocs(collection(como('caja1'), 'locales/L1/autorizaciones')))
  })
})

describe('Respuesta del administrador', () => {
  const pendiente = () => ({
    tipo: 'descuento', cajaId: 'c1', estado: 'pendiente', motivo: 'x', detalle: { texto: 't' },
    createdAt: serverTimestamp(),
  })
  const respuesta = (estado, extra = {}) => ({
    estado, resueltoPor: 'admin1', resueltoPorNombre: 'Admin L1', resueltoEn: serverTimestamp(), ...extra,
  })

  it('el administrador aprueba una solicitud dejando su nombre y la hora', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), pendiente())
    await assertSucceeds(updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/s1'), respuesta('aprobada')))
  })

  it('el administrador también puede rechazar', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), pendiente())
    await assertSucceeds(updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/s1'), respuesta('rechazada')))
  })

  it('al responder no se puede cambiar el tipo ni el detalle de la solicitud', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), pendiente())
    await assertFails(
      updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/s1'), respuesta('aprobada', { tipo: 'anular_venta' })),
    )
  })

  it('una solicitud ya resuelta no se puede resolver de nuevo', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), pendiente())
    await updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/s1'), respuesta('rechazada'))
    await assertFails(updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/s1'), respuesta('aprobada')))
  })

  it('el administrador de otro local no responde solicitudes ajenas', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), pendiente())
    await assertFails(
      updateDoc(doc(como('admin2'), 'locales/L1/autorizaciones/s1'), respuesta('aprobada', { resueltoPor: 'admin2' })),
    )
  })

  it('la caja no puede aprobar su propia solicitud', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), pendiente())
    await assertFails(
      updateDoc(doc(como('caja1'), 'locales/L1/autorizaciones/s1'), respuesta('aprobada', { resueltoPor: 'caja1' })),
    )
  })
})

describe('Cancelación de la caja', () => {
  const ruta = 'locales/L1/autorizaciones/s1'
  const cancelacion = (extra = {}) => ({ estado: 'cancelada', canceladoEn: serverTimestamp(), ...extra })
  const respuesta = (estado) => ({
    estado, resueltoPor: 'admin1', resueltoPorNombre: 'Admin L1', resueltoEn: serverTimestamp(),
  })

  beforeEach(async () => {
    await setDoc(doc(como('caja1'), ruta), {
      tipo: 'anular_venta', cajaId: 'c1', ventaId: 'v1', estado: 'pendiente', motivo: 'x',
      detalle: { texto: 't' }, createdAt: serverTimestamp(),
    })
  })

  it('la caja cancela su propia solicitud pendiente', async () => {
    await assertSucceeds(updateDoc(doc(como('caja1'), ruta), cancelacion()))
  })

  it('otra caja no puede cancelarla, y el administrador responde pero no cancela', async () => {
    await assertFails(updateDoc(doc(como('caja1b'), ruta), cancelacion()))
    await assertFails(updateDoc(doc(como('admin1'), ruta), cancelacion()))
  })

  it('al cancelar no se puede cambiar nada más ni inventar la hora', async () => {
    await assertFails(updateDoc(doc(como('caja1'), ruta), cancelacion({ motivo: 'otro' })))
    await assertFails(updateDoc(doc(como('caja1'), ruta), cancelacion({ ventaId: 'v2' })))
    await assertFails(updateDoc(doc(como('caja1'), ruta), cancelacion({ resueltoPor: 'admin1' })))
    await assertFails(updateDoc(doc(como('caja1'), ruta), cancelacion({ canceladoEn: haceMinutos(5) })))
    await assertFails(updateDoc(doc(como('caja1'), ruta), { estado: 'cancelada' }))
  })

  it('una solicitud ya respondida no se puede cancelar', async () => {
    await updateDoc(doc(como('admin1'), ruta), respuesta('aprobada'))
    await assertFails(updateDoc(doc(como('caja1'), ruta), cancelacion()))
  })

  it('una solicitud cancelada no se puede aprobar, rechazar ni reabrir', async () => {
    await updateDoc(doc(como('caja1'), ruta), cancelacion())
    await assertFails(updateDoc(doc(como('admin1'), ruta), respuesta('aprobada')))
    await assertFails(updateDoc(doc(como('admin1'), ruta), respuesta('rechazada')))
    await assertFails(updateDoc(doc(como('caja1'), ruta), { estado: 'pendiente' }))
  })

  it('una solicitud cancelada no sirve para anular la venta', async () => {
    await updateDoc(doc(como('caja1'), ruta), cancelacion())
    await assertFails(anular(como('caja1'), 's1'))
  })
})
