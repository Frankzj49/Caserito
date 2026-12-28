import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { registrarActividad } from './actividad'

// Una aprobación solo sirve durante 10 minutos (las reglas lo exigen para anular ventas).
export const VIGENCIA_MS = 10 * 60 * 1000

export const TIPOS_AUTORIZACION = {
  quitar_item: 'Quitar productos',
  descuento: 'Descuento',
  cambio_precio: 'Cambio de precio',
  anular_venta: 'Anular venta',
}

// La caja pide una autorización al administrador. Devuelve el id de la solicitud.
// `detalle.texto` es lo que lee el administrador al decidir.
export async function solicitarAutorizacion({
  perfil, // auth.perfil
  caja,
  empleado, // { id, nombre }
  tipo, // 'quitar_item' | 'descuento' | 'cambio_precio' | 'anular_venta'
  motivo,
  detalle,
  ventaId = null,
}) {
  const ref = doc(collection(db, 'locales', perfil.localId, 'autorizaciones'))
  const lote = writeBatch(db)

  const datos = {
    tipo,
    cajaId: caja.id,
    cajaNombre: caja.nombre,
    empleadoId: empleado.id,
    empleadoNombre: empleado.nombre,
    estado: 'pendiente',
    motivo: motivo ?? '',
    detalle,
    createdAt: serverTimestamp(),
  }
  if (ventaId) datos.ventaId = ventaId
  lote.set(ref, datos)

  registrarActividad(lote, perfil, {
    tipo: 'autorizacion_solicitada',
    categoria: 'autorizaciones',
    mensaje: `${caja.nombre}: ${detalle.texto}`,
    entidadId: ref.id,
    cajaId: caja.id,
    empleadoNombre: empleado.nombre,
  })

  await lote.commit()
  return ref.id
}

// La caja cancela su solicitud para que el administrador ya no pueda aprobarla.
// Las reglas lo rechazan si el administrador respondió antes.
export async function cancelarAutorizacion({ perfil, caja, empleado, id, texto }) {
  const lote = writeBatch(db)
  lote.update(doc(db, 'locales', perfil.localId, 'autorizaciones', id), {
    estado: 'cancelada',
    canceladoEn: serverTimestamp(),
  })
  registrarActividad(lote, perfil, {
    tipo: 'autorizacion_cancelada',
    categoria: 'autorizaciones',
    mensaje: `Cancelada por la caja (${caja.nombre}): ${texto}`,
    entidadId: id,
    cajaId: caja.id,
    empleadoNombre: empleado.nombre,
  })
  await lote.commit()
}
