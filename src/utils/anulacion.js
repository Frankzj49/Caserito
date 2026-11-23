import { collection, doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { registrarActividad } from './actividad'
import { formatoCLP } from './formato'

// Anula una venta del turno actual con una autorización aprobada. En UN solo lote:
// la venta pasa a "anulada", se devuelve el stock y quedan los movimientos y el aviso.
export async function registrarAnulacion({ perfil, caja, empleado, venta, autorizacionId, motivo }) {
  const base = ['locales', perfil.localId]
  const lote = writeBatch(db)

  lote.update(doc(db, ...base, 'ventas', venta.id), {
    estado: 'anulada',
    anulacion: {
      autorizacionId,
      motivo,
      empleadoId: empleado.id,
      empleadoNombre: empleado.nombre,
    },
  })

  for (const item of venta.items) {
    lote.update(doc(db, ...base, 'productos', item.productoId), {
      stock: increment(item.cantidad),
      ultimaVentaId: venta.id,
    })
    lote.set(doc(collection(db, ...base, 'movimientos')), {
      tipo: 'anulacion',
      productoId: item.productoId,
      cajaId: caja.id,
      delta: item.cantidad,
      ventaId: venta.id,
      empleadoId: empleado.id,
      createdAt: serverTimestamp(),
    })
  }

  registrarActividad(lote, perfil, {
    tipo: 'venta_anulada',
    categoria: 'ventas',
    mensaje: `Venta ${venta.numero} anulada (${formatoCLP(venta.total)}): ${motivo}`,
    entidadId: venta.id,
    cajaId: caja.id,
    empleadoNombre: empleado.nombre,
  })

  await lote.commit()
}
