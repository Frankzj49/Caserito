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
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'

// Requiere los emuladores corriendo (npm run emulators).
// Usa un proyecto de prueba aparte ("demo-...") para no tocar los datos de desarrollo.
let env

const como = (uid) => env.authenticatedContext(uid).firestore()
const anonimo = () => env.unauthenticatedContext().firestore()

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pos-core-test',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await sembrar()
})

async function sembrar() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const datos = [
      ['usuarios/admin1', { localId: 'L1', rol: 'admin', activo: true, nombre: 'Admin L1' }],
      ['usuarios/caja1', { localId: 'L1', rol: 'caja', cajaId: 'c1', activo: true, nombre: 'Caja 1' }],
      ['usuarios/caja1b', { localId: 'L1', rol: 'caja', cajaId: 'c2', activo: true, nombre: 'Caja 2' }],
      ['usuarios/cajaInactiva', { localId: 'L1', rol: 'caja', cajaId: 'c1', activo: false }],
      ['usuarios/admin2', { localId: 'L2', rol: 'admin', activo: true, nombre: 'Admin L2' }],
      ['locales/L1', { nombre: 'Local 1' }],
      ['locales/L2', { nombre: 'Local 2' }],
      ['locales/L1/cajas/c1', { nombre: 'Caja 1', prefijo: 'C1', secuenciaVenta: 0, activa: true }],
      ['locales/L1/cajas/c2', { nombre: 'Caja 2', prefijo: 'C2', secuenciaVenta: 0, activa: true }],
      ['locales/L1/productos/p1', { nombre: 'Bebida', precio: 1000, stock: 10, stockMinimo: 5, codigos: ['111'] }],
      ['locales/L2/productos/p1', { nombre: 'Bebida L2', precio: 1000, stock: 10, stockMinimo: 5, codigos: ['111'] }],
      ['locales/L1/turnos/t1', { cajaId: 'c1', estado: 'abierto', montoInicial: 20000 }],
      ['locales/L1/empleados/e1', { nombre: 'Ana', pinHash: 'x', pinSalt: 'y', activo: true }],
    ]
    for (const [ruta, contenido] of datos) {
      await setDoc(doc(db, ruta), contenido)
    }
  })
}

// ---------- Ayudantes de ventas ----------
function ventaDatos(extra = {}) {
  return {
    numero: 'C1-0001',
    secuencia: 1,
    cajaId: 'c1',
    turnoId: 't1',
    empleadoId: 'e1',
    estado: 'completada',
    metodoPago: 'efectivo',
    total: 2000,
    items: [{ productoId: 'p1', nombre: 'Bebida', cantidad: 2, precio: 1000, subtotal: 2000 }],
    createdAt: serverTimestamp(),
    ...extra,
  }
}

// Registra una venta como lo hará la app: un solo lote atómico
function registrarVenta(db, { ventaId = 'v1', venta = ventaDatos(), seq = 1, productoId = 'p1' } = {}) {
  const lote = writeBatch(db)
  lote.set(doc(db, 'locales/L1/ventas', ventaId), venta)
  lote.update(doc(db, 'locales/L1/cajas/c1'), { secuenciaVenta: seq })
  lote.update(doc(db, 'locales/L1/productos', productoId), {
    stock: increment(-2),
    ultimaVentaId: ventaId,
  })
  lote.set(doc(db, 'locales/L1/movimientos', `m-${ventaId}`), {
    tipo: 'venta',
    cajaId: 'c1',
    productoId,
    delta: -2,
    ventaId,
    createdAt: serverTimestamp(),
  })
  return lote.commit()
}

// ===================================================================
describe('Aislamiento entre locales', () => {
  it('el administrador lee productos de su local', async () => {
    await assertSucceeds(getDoc(doc(como('admin1'), 'locales/L1/productos/p1')))
  })

  it('el administrador NO lee productos de otro local', async () => {
    await assertFails(getDoc(doc(como('admin2'), 'locales/L1/productos/p1')))
  })

  it('la caja NO lee productos de otro local', async () => {
    await assertFails(getDoc(doc(como('caja1'), 'locales/L2/productos/p1')))
  })

  it('el administrador lista los productos de su local pero no los de otro', async () => {
    await assertSucceeds(getDocs(collection(como('admin1'), 'locales/L1/productos')))
    await assertFails(getDocs(collection(como('admin2'), 'locales/L1/productos')))
  })

  it('sin sesión no se lee nada', async () => {
    await assertFails(getDoc(doc(anonimo(), 'locales/L1/productos/p1')))
  })

  it('una cuenta sin perfil no lee nada', async () => {
    await assertFails(getDoc(doc(como('desconocido'), 'locales/L1/productos/p1')))
  })

  it('una cuenta desactivada no lee nada', async () => {
    await assertFails(getDoc(doc(como('cajaInactiva'), 'locales/L1/productos/p1')))
  })
})

// ===================================================================
describe('Usuarios y roles', () => {
  it('cada cuenta lee solo su propio perfil', async () => {
    await assertSucceeds(getDoc(doc(como('caja1'), 'usuarios/caja1')))
    await assertFails(getDoc(doc(como('caja1'), 'usuarios/admin1')))
  })

  it('nadie puede listar usuarios', async () => {
    await assertFails(getDocs(collection(como('admin1'), 'usuarios')))
  })

  it('una caja NO puede cambiarse el rol a administrador', async () => {
    await assertFails(updateDoc(doc(como('caja1'), 'usuarios/caja1'), { rol: 'admin' }))
  })

  it('una cuenta nueva NO puede crearse su propio perfil de administrador', async () => {
    await assertFails(
      setDoc(doc(como('intruso'), 'usuarios/intruso'), { localId: 'L1', rol: 'admin', activo: true }),
    )
  })

  it('el administrador crea una cuenta de caja en su local', async () => {
    await assertSucceeds(
      setDoc(doc(como('admin1'), 'usuarios/caja-nueva'), {
        localId: 'L1', rol: 'caja', cajaId: 'c3', nombre: 'Caja 3', activo: true,
      }),
    )
  })

  it('el administrador NO crea otro administrador', async () => {
    await assertFails(
      setDoc(doc(como('admin1'), 'usuarios/otro-admin'), { localId: 'L1', rol: 'admin', activo: true }),
    )
  })

  it('el administrador NO crea cuentas en otro local', async () => {
    await assertFails(
      setDoc(doc(como('admin1'), 'usuarios/caja-ajena'), {
        localId: 'L2', rol: 'caja', cajaId: 'c9', nombre: 'Ajena', activo: true,
      }),
    )
  })

  it('el administrador desactiva una caja de su local', async () => {
    await assertSucceeds(
      updateDoc(doc(como('admin1'), 'usuarios/caja1'), { activo: false }),
    )
  })

  it('el administrador NO modifica cuentas de otro local', async () => {
    await assertFails(updateDoc(doc(como('admin2'), 'usuarios/caja1'), { activo: false }))
  })
})

// ===================================================================
describe('Productos y catálogo', () => {
  const nuevoProducto = { nombre: 'Galletas', precio: 800, stock: 0, stockMinimo: 5, codigos: ['222'] }

  it('el administrador crea y edita productos', async () => {
    const db = como('admin1')
    await assertSucceeds(setDoc(doc(db, 'locales/L1/productos/p2'), nuevoProducto))
    await assertSucceeds(updateDoc(doc(db, 'locales/L1/productos/p2'), { precio: 900 }))
  })

  it('la caja NO crea productos', async () => {
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/productos/p2'), nuevoProducto))
  })

  it('la caja NO cambia precios', async () => {
    await assertFails(updateDoc(doc(como('caja1'), 'locales/L1/productos/p1'), { precio: 1 }))
  })

  it('la caja NO borra productos', async () => {
    await assertFails(deleteDoc(doc(como('caja1'), 'locales/L1/productos/p1')))
  })

  it('la caja NO sube stock por su cuenta', async () => {
    await assertFails(
      updateDoc(doc(como('caja1'), 'locales/L1/productos/p1'), { stock: 50, ultimaVentaId: 'inexistente' }),
    )
  })

  it('la caja NO baja stock sin una venta', async () => {
    await assertFails(
      updateDoc(doc(como('caja1'), 'locales/L1/productos/p1'), { stock: 1, ultimaVentaId: 'inexistente' }),
    )
  })

  it('la caja NO escribe empleados', async () => {
    await assertFails(setDoc(doc(como('caja1'), 'locales/L1/empleados/e2'), { nombre: 'X' }))
  })

  it('la caja SÍ lee empleados (para verificar el PIN)', async () => {
    await assertSucceeds(getDoc(doc(como('caja1'), 'locales/L1/empleados/e1')))
  })
})

// ===================================================================
describe('Ventas', () => {
  it('la caja registra una venta válida (lote atómico)', async () => {
    await assertSucceeds(registrarVenta(como('caja1')))
  })

  it('la venta con prefijo ajeno se rechaza', async () => {
    await assertFails(registrarVenta(como('caja1'), { venta: ventaDatos({ numero: 'C2-0001' }) }))
  })

  it('la venta con secuencia equivocada se rechaza', async () => {
    await assertFails(
      registrarVenta(como('caja1'), { venta: ventaDatos({ secuencia: 5 }), seq: 5 }),
    )
  })

  it('la venta declarando otra caja se rechaza', async () => {
    await assertFails(registrarVenta(como('caja1'), { venta: ventaDatos({ cajaId: 'c2' }) }))
  })

  it('un método de pago no permitido se rechaza', async () => {
    await assertFails(
      registrarVenta(como('caja1'), { venta: ventaDatos({ metodoPago: 'transferencia' }) }),
    )
  })

  it('una venta sin productos se rechaza', async () => {
    await assertFails(registrarVenta(como('caja1'), { venta: ventaDatos({ items: [] }) }))
  })

  it('una venta con total decimal se rechaza (los montos son enteros)', async () => {
    await assertFails(registrarVenta(como('caja1'), { venta: ventaDatos({ total: 1999.5 }) }))
  })

  it('la venta sobre un turno cerrado se rechaza', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'locales/L1/turnos/t1'), { estado: 'cerrado' })
    })
    await assertFails(registrarVenta(como('caja1')))
  })

  it('una venta ya registrada NO se puede editar', async () => {
    await registrarVenta(como('caja1'))
    await assertFails(updateDoc(doc(como('caja1'), 'locales/L1/ventas/v1'), { total: 1 }))
  })

  it('una venta NO se puede borrar', async () => {
    await registrarVenta(como('caja1'))
    await assertFails(deleteDoc(doc(como('caja1'), 'locales/L1/ventas/v1')))
    await assertFails(deleteDoc(doc(como('admin1'), 'locales/L1/ventas/v1')))
  })

  it('una caja NO lee las ventas de otra caja', async () => {
    await registrarVenta(como('caja1'))
    await assertFails(getDoc(doc(como('caja1b'), 'locales/L1/ventas/v1')))
  })

  it('la caja lista solo sus ventas (consulta filtrada por su caja)', async () => {
    const db = como('caja1')
    await assertSucceeds(
      getDocs(query(collection(db, 'locales/L1/ventas'), where('cajaId', '==', 'c1'))),
    )
    await assertFails(getDocs(collection(db, 'locales/L1/ventas')))
  })

  it('el administrador lee las ventas de su local', async () => {
    await registrarVenta(como('caja1'))
    await assertSucceeds(getDoc(doc(como('admin1'), 'locales/L1/ventas/v1')))
  })

  describe('producto por peso (stock en gramos)', () => {
    const vender = async (delta) => {
      await env.withSecurityRulesDisabled((ctx) =>
        setDoc(doc(ctx.firestore(), 'locales/L1/productos/fruta'), {
          nombre: 'Fruta', precio: 1800, stock: 12000, stockMinimo: 4000, codigos: ['INT-000002'], porPeso: true,
        }),
      )
      const db = como('caja1')
      const lote = writeBatch(db)
      lote.set(doc(db, 'locales/L1/ventas/vpeso'), ventaDatos({
        total: 900,
        items: [{ productoId: 'fruta', nombre: 'Fruta', cantidad: 500, porPeso: true, precio: 1800, subtotal: 900 }],
      }))
      lote.update(doc(db, 'locales/L1/cajas/c1'), { secuenciaVenta: 1 })
      lote.update(doc(db, 'locales/L1/productos/fruta'), { stock: increment(delta), ultimaVentaId: 'vpeso' })
      return lote.commit()
    }

    it('vender 0,5 kg descuenta 500 gramos', async () => {
      await assertSucceeds(vender(-500))
    })

    it('NO se puede dejar el stock con decimales', async () => {
      await assertFails(vender(-0.5))
    })
  })

  it('una venta de 12 productos cabe en un solo lote (límite de accesos de las reglas)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      for (let i = 1; i <= 12; i++) {
        await setDoc(doc(db, `locales/L1/productos/m${i}`), {
          nombre: `Producto ${i}`, precio: 1000, stock: 10, stockMinimo: 5, codigos: [`m${i}`],
        })
      }
    })
    const db = como('caja1')
    const lote = writeBatch(db)
    lote.set(doc(db, 'locales/L1/ventas/vgrande'), ventaDatos({
      total: 12000,
      items: Array.from({ length: 12 }, (_, i) => ({
        productoId: `m${i + 1}`, nombre: `Producto ${i + 1}`, cantidad: 1, precio: 1000, subtotal: 1000,
      })),
    }))
    lote.update(doc(db, 'locales/L1/cajas/c1'), { secuenciaVenta: 1 })
    for (let i = 1; i <= 12; i++) {
      lote.update(doc(db, `locales/L1/productos/m${i}`), { stock: increment(-1), ultimaVentaId: 'vgrande' })
      lote.set(doc(db, `locales/L1/movimientos/mm${i}`), {
        tipo: 'venta', cajaId: 'c1', productoId: `m${i}`, delta: -1, ventaId: 'vgrande',
        createdAt: serverTimestamp(),
      })
    }
    await assertSucceeds(lote.commit())
  })

  // `ventaValida()` exige que `total` sea exactamente la suma de `items[].subtotal`
  // (revisión de seguridad 2027-01-01): una venta con un total menor al real se rechaza.
  it('una venta con el total falseado (no coincide con los ítems) se rechaza', async () => {
    await assertFails(
      registrarVenta(como('caja1'), {
        // 2 bebidas a $1.000 valen $2.000 (items[0].subtotal: 2000); se declara total: 1.
        venta: ventaDatos({ total: 1 }),
      }),
    )
  })

  it('una venta con más de 40 líneas se rechaza (no se puede sumar el subtotal más allá del tope)', async () => {
    const db = como('caja1')
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (let i = 1; i <= 41; i++) {
        await setDoc(doc(ctx.firestore(), `locales/L1/productos/x${i}`), {
          nombre: `Producto ${i}`, precio: 1000, stock: 10, stockMinimo: 5, codigos: [`x${i}`],
        })
      }
    })
    const lote = writeBatch(db)
    lote.set(doc(db, 'locales/L1/ventas/v41'), ventaDatos({
      total: 41000,
      items: Array.from({ length: 41 }, (_, i) => ({
        productoId: `x${i + 1}`, nombre: `Producto ${i + 1}`, cantidad: 1, precio: 1000, subtotal: 1000,
      })),
    }))
    lote.update(doc(db, 'locales/L1/cajas/c1'), { secuenciaVenta: 1 })
    for (let i = 1; i <= 41; i++) {
      lote.update(doc(db, `locales/L1/productos/x${i}`), { stock: increment(-1), ultimaVentaId: 'v41' })
    }
    await assertFails(lote.commit())
  })
})

// ===================================================================
describe('Anulación de ventas', () => {
  function anular(db, autorizacionId) {
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales/L1/ventas/v1'), {
      estado: 'anulada',
      anulacion: { autorizacionId, motivo: 'error de digitación', empleadoId: 'e1' },
    })
    lote.update(doc(db, 'locales/L1/productos/p1'), { stock: increment(2), ultimaVentaId: 'v1' })
    lote.set(doc(db, 'locales/L1/movimientos/m-anul'), {
      tipo: 'anulacion', cajaId: 'c1', productoId: 'p1', delta: 2, ventaId: 'v1',
      createdAt: serverTimestamp(),
    })
    return lote.commit()
  }

  async function crearAutorizacion(id, extra = {}) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `locales/L1/autorizaciones/${id}`), {
        tipo: 'anular_venta', cajaId: 'c1', ventaId: 'v1', estado: 'aprobada',
        resueltoEn: Timestamp.fromMillis(Date.now()), ...extra,
      })
    })
  }

  it('sin autorización aprobada NO se anula', async () => {
    await registrarVenta(como('caja1'))
    await assertFails(anular(como('caja1'), 'no-existe'))
  })

  it('con una autorización PENDIENTE NO se anula', async () => {
    await registrarVenta(como('caja1'))
    await crearAutorizacion('a-pend', { estado: 'pendiente' })
    await assertFails(anular(como('caja1'), 'a-pend'))
  })

  it('con una autorización aprobada de OTRA venta NO se anula', async () => {
    await registrarVenta(como('caja1'))
    await crearAutorizacion('a-otra', { ventaId: 'otra-venta' })
    await assertFails(anular(como('caja1'), 'a-otra'))
  })

  it('con una autorización aprobada SÍ se anula y se devuelve el stock', async () => {
    await registrarVenta(como('caja1'))
    await crearAutorizacion('a-ok')
    await assertSucceeds(anular(como('caja1'), 'a-ok'))
  })

  it('una venta ya anulada NO se puede anular de nuevo', async () => {
    await registrarVenta(como('caja1'))
    await crearAutorizacion('a-ok')
    await anular(como('caja1'), 'a-ok')
    await assertFails(anular(como('caja1'), 'a-ok'))
  })

  it('una autorización aprobada para una venta NO sirve para anular otra venta', async () => {
    const db = como('caja1')
    await registrarVenta(db, { ventaId: 'v1' })
    await registrarVenta(db, {
      ventaId: 'v2',
      venta: ventaDatos({ numero: 'C1-0002', secuencia: 2 }),
      seq: 2,
    })
    await crearAutorizacion('a-ok') // aprobada para ventaId: 'v1'
    const anularOtra = writeBatch(db)
    anularOtra.update(doc(db, 'locales/L1/ventas/v2'), {
      estado: 'anulada',
      anulacion: { autorizacionId: 'a-ok', motivo: 'reusar autorización de otra venta', empleadoId: 'e1' },
    })
    anularOtra.update(doc(db, 'locales/L1/productos/p1'), { stock: increment(2), ultimaVentaId: 'v2' })
    await assertFails(anularOtra.commit())
  })
})

// ===================================================================
describe('Autorizaciones del administrador', () => {
  const solicitud = (extra = {}) => ({
    tipo: 'descuento', cajaId: 'c1', estado: 'pendiente', createdAt: serverTimestamp(), ...extra,
  })

  it('la caja crea una solicitud pendiente', async () => {
    await assertSucceeds(setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud()))
  })

  it('la caja NO puede crear una solicitud ya aprobada', async () => {
    await assertFails(
      setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud({ estado: 'aprobada' })),
    )
  })

  it('la caja NO crea solicitudes a nombre de otra caja', async () => {
    await assertFails(
      setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud({ cajaId: 'c2' })),
    )
  })

  it('la caja NO aprueba su propia solicitud', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud())
    await assertFails(
      updateDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), {
        estado: 'aprobada', resueltoPor: 'caja1', resueltoEn: serverTimestamp(),
      }),
    )
  })

  it('el administrador aprueba una solicitud de su local', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud())
    await assertSucceeds(
      updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/a1'), {
        estado: 'aprobada', resueltoPor: 'admin1', resueltoEn: serverTimestamp(),
      }),
    )
  })

  it('el administrador de otro local NO aprueba', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud())
    await assertFails(
      updateDoc(doc(como('admin2'), 'locales/L1/autorizaciones/a1'), {
        estado: 'aprobada', resueltoPor: 'admin2', resueltoEn: serverTimestamp(),
      }),
    )
  })

  it('el administrador NO aprueba a nombre de otra persona', async () => {
    await setDoc(doc(como('caja1'), 'locales/L1/autorizaciones/a1'), solicitud())
    await assertFails(
      updateDoc(doc(como('admin1'), 'locales/L1/autorizaciones/a1'), {
        estado: 'aprobada', resueltoPor: 'otra-persona', resueltoEn: serverTimestamp(),
      }),
    )
  })
})

// ===================================================================
describe('Turnos de caja', () => {
  it('la caja abre un turno para sí misma', async () => {
    await assertSucceeds(
      setDoc(doc(como('caja1'), 'locales/L1/turnos/t2'), {
        cajaId: 'c1', estado: 'abierto', montoInicial: 10000, empleadoId: 'e1',
      }),
    )
  })

  it('la caja NO abre un turno para otra caja', async () => {
    await assertFails(
      setDoc(doc(como('caja1'), 'locales/L1/turnos/t2'), {
        cajaId: 'c2', estado: 'abierto', montoInicial: 10000,
      }),
    )
  })

  it('la caja cierra su turno registrando el efectivo contado', async () => {
    await assertSucceeds(
      updateDoc(doc(como('caja1'), 'locales/L1/turnos/t1'), {
        estado: 'cerrado', efectivoContado: 20000, efectivoEsperado: 20000, diferencia: 0,
        cerradoEn: serverTimestamp(),
      }),
    )
  })

  it('un turno cerrado NO se puede reabrir ni editar', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'locales/L1/turnos/t1'), { estado: 'cerrado' })
    })
    await assertFails(updateDoc(doc(como('caja1'), 'locales/L1/turnos/t1'), { estado: 'abierto' }))
  })

  it('una caja NO lee el turno de otra caja', async () => {
    await assertFails(getDoc(doc(como('caja1b'), 'locales/L1/turnos/t1')))
  })

  it('el administrador lee los turnos de su local', async () => {
    await assertSucceeds(getDoc(doc(como('admin1'), 'locales/L1/turnos/t1')))
  })
})
