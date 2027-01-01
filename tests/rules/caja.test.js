import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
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

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pos-core-test-caja',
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
      ['usuarios/caja1b', { localId: 'L1', rol: 'caja', cajaId: 'c2', activo: true, nombre: 'Caja 2' }],
      ['locales/L1', { nombre: 'Local 1' }],
      ['locales/L1/cajas/c1', { nombre: 'Caja 1', prefijo: 'C1', secuenciaVenta: 0, activa: true }],
      ['locales/L1/cajas/c2', { nombre: 'Caja 2', prefijo: 'C2', secuenciaVenta: 0, activa: true }],
      ['locales/L1/empleados/e1', { nombre: 'Ana', pinHash: 'x', pinSalt: 'y', activo: true }],
      ['locales/L1/turnos/t1', { cajaId: 'c1', estado: 'abierto', montoInicial: 20000 }],
      ['locales/L1/productos/p1', { nombre: 'Bebida', precio: 1000, stock: 10, stockMinimo: 5, codigos: ['111'] }],
    ]
    for (const [ruta, contenido] of datos) await setDoc(doc(db, ruta), contenido)
  })
})

const movimiento = (extra = {}) => ({
  turnoId: 't1',
  cajaId: 'c1',
  tipo: 'retiro',
  monto: 15000,
  motivo: 'Depósito al banco',
  empleadoId: 'e1',
  empleadoNombre: 'Ana',
  createdAt: serverTimestamp(),
  ...extra,
})

describe('Retiros e ingresos de efectivo', () => {
  it('la caja registra un retiro y un ingreso en su turno abierto', async () => {
    const db = como('caja1')
    await assertSucceeds(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m1'), movimiento()))
    await assertSucceeds(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m2'), movimiento({ tipo: 'ingreso', monto: 5000, motivo: 'Cambio' })))
  })

  it('un monto en cero, negativo o decimal se rechaza', async () => {
    const db = como('caja1')
    await assertFails(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m1'), movimiento({ monto: 0 })))
    await assertFails(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m2'), movimiento({ monto: -500 })))
    await assertFails(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m3'), movimiento({ monto: 100.5 })))
  })

  it('un tipo distinto de retiro o ingreso se rechaza', async () => {
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/movimientosEfectivo/m1'), movimiento({ tipo: 'regalo' })))
  })

  it('la caja NO registra movimientos a nombre de otra caja', async () => {
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/movimientosEfectivo/m1'), movimiento({ cajaId: 'c2' })))
  })

  it('un movimiento sobre un turno cerrado o ajeno se rechaza', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'locales/L1/turnos/t1'), { estado: 'cerrado' })
    })
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/movimientosEfectivo/m1'), movimiento()))
    await assertFails(setDoc(doc(como('caja1b'), 'locales/L1/movimientosEfectivo/m2'), movimiento({ cajaId: 'c2' })))
  })

  it('un movimiento sin motivo o con hora del cliente se rechaza', async () => {
    const db = como('caja1')
    const sinMotivo = movimiento()
    delete sinMotivo.motivo
    await assertFails(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m1'), sinMotivo))
    await assertFails(setDoc(doc(db, 'locales/L1/movimientosEfectivo/m2'), movimiento({ createdAt: new Date() })))
  })

  it('un movimiento no se puede editar ni borrar', async () => {
    const db = como('caja1')
    await setDoc(doc(db, 'locales/L1/movimientosEfectivo/m1'), movimiento())
    await assertFails(updateDoc(doc(db, 'locales/L1/movimientosEfectivo/m1'), { monto: 1 }))
    await assertFails(deleteDoc(doc(db, 'locales/L1/movimientosEfectivo/m1')))
  })

  it('la caja lista solo los movimientos de su propia caja; el administrador lee todos', async () => {
    const db = como('caja1')
    await setDoc(doc(db, 'locales/L1/movimientosEfectivo/m1'), movimiento())
    await assertSucceeds(
      getDocs(query(collection(db, 'locales/L1/movimientosEfectivo'), where('cajaId', '==', 'c1'), where('turnoId', '==', 't1'))),
    )
    await assertFails(getDocs(collection(db, 'locales/L1/movimientosEfectivo')))
    await assertSucceeds(getDoc(doc(como('admin1'), 'locales/L1/movimientosEfectivo/m1')))
    await assertFails(getDoc(doc(como('caja1b'), 'locales/L1/movimientosEfectivo/m1')))
  })
})

describe('Turnos', () => {
  it('la caja abre un turno guardando el empleado y el monto inicial', async () => {
    await assertSucceeds(
      setDoc(doc(como('caja1'), 'locales/L1/turnos/t2'), {
        cajaId: 'c1', cajaNombre: 'Caja 1', estado: 'abierto', montoInicial: 30000,
        empleadoId: 'e1', empleadoNombre: 'Ana', abiertoEn: serverTimestamp(),
      }),
    )
  })

  it('la caja cierra su turno con el conteo, la diferencia y un resumen', async () => {
    await assertSucceeds(
      updateDoc(doc(como('caja1'), 'locales/L1/turnos/t1'), {
        estado: 'cerrado', cerradoEn: serverTimestamp(), efectivoContado: 41000, efectivoEsperado: 41500,
        diferencia: -500, cerradoPorEmpleadoId: 'e1', cerradoPorEmpleadoNombre: 'Ana',
        resumen: { cantidadVentas: 12, totalVentas: 52000, efectivo: 21500, tarjeta: 30500, ingresos: 0, retiros: 0 },
      }),
    )
  })

  it('el cierre no puede cambiar otros datos del turno (por ejemplo el monto inicial)', async () => {
    await assertFails(
      updateDoc(doc(como('caja1'), 'locales/L1/turnos/t1'), { estado: 'cerrado', montoInicial: 1 }),
    )
  })

  it('la caja consulta su turno abierto', async () => {
    await assertSucceeds(
      getDocs(query(collection(como('caja1'), 'locales/L1/turnos'), where('cajaId', '==', 'c1'), where('estado', '==', 'abierto'))),
    )
  })
})

describe('Venta con muchos productos', () => {
  it('una venta de 40 líneas cabe en un solo lote (límite de accesos de las reglas)', async () => {
    const N = 40
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      for (let i = 1; i <= N; i++) {
        await setDoc(doc(db, `locales/L1/productos/g${i}`), {
          nombre: `Producto ${i}`, precio: 1000, stock: 10, stockMinimo: 2, codigos: [`g${i}`],
        })
      }
    })
    const db = como('caja1')
    const lote = writeBatch(db)
    lote.set(doc(db, 'locales/L1/ventas/vgrande'), {
      numero: 'C1-0001', secuencia: 1, cajaId: 'c1', turnoId: 't1', empleadoId: 'e1',
      estado: 'completada', metodoPago: 'efectivo', total: N * 1000, neto: 33613, iva: 6387,
      items: Array.from({ length: N }, (_, i) => ({
        productoId: `g${i + 1}`, nombre: `Producto ${i + 1}`, cantidad: 1, precio: 1000, subtotal: 1000,
      })),
      createdAt: serverTimestamp(),
    })
    lote.update(doc(db, 'locales/L1/cajas/c1'), { secuenciaVenta: 1 })
    for (let i = 1; i <= N; i++) {
      lote.update(doc(db, `locales/L1/productos/g${i}`), { stock: increment(-1), ultimaVentaId: 'vgrande' })
      lote.set(doc(db, `locales/L1/movimientos/mv${i}`), {
        tipo: 'venta', productoId: `g${i}`, cajaId: 'c1', delta: -1, ventaId: 'vgrande', createdAt: serverTimestamp(),
      })
    }
    await assertSucceeds(lote.commit())
  })
})
