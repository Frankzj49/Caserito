import { collection, doc, serverTimestamp, Timestamp } from 'firebase/firestore'
import { db } from '../firebase'

// Categorías (apartados) de las notificaciones.
export const CATEGORIAS = {
  ventas: { etiqueta: 'Ventas', icono: '🧾' },
  inventario: { etiqueta: 'Inventario', icono: '📦' },
  productos: { etiqueta: 'Productos', icono: '🏷️' },
  caja: { etiqueta: 'Caja', icono: '💰' },
  autorizaciones: { etiqueta: 'Autorizaciones', icono: '🔐' },
  catalogo: { etiqueta: 'Catálogo', icono: '📂' },
  personal: { etiqueta: 'Personal', icono: '👥' },
}

// Pantalla del panel a la que lleva cada tipo de evento (si ya existe).
export const RUTA_POR_TIPO = {
  producto_creado: 'admin-productos',
  producto_editado: 'admin-productos',
  producto_activado: 'admin-productos',
  producto_desactivado: 'admin-productos',
  stock_ingreso: 'admin-productos',
  stock_conteo: 'admin-productos',
  stock_bajo: 'admin-productos',
  stock_descuadre: 'admin-productos',
  categoria_creada: 'admin-categorias',
  categoria_renombrada: 'admin-categorias',
  proveedor_creado: 'admin-proveedores',
  proveedor_editado: 'admin-proveedores',
  caja_creada: 'admin-cajas',
  caja_desactivada: 'admin-cajas',
  caja_activada: 'admin-cajas',
  caja_acceso_restablecido: 'admin-cajas',
  empleado_creado: 'admin-empleados',
  empleado_desactivado: 'admin-empleados',
  empleado_activado: 'admin-empleados',
  pin_cambiado: 'admin-empleados',
  autorizacion_solicitada: 'admin-autorizaciones',
  autorizacion_aprobada: 'admin-autorizaciones',
  autorizacion_rechazada: 'admin-autorizaciones',
  autorizacion_cancelada: 'admin-autorizaciones',
}

// Tipos que se destacan como alerta; el resto es informativo.
const ALERTAS = new Set([
  'stock_bajo',
  'stock_descuadre',
  'diferencia_caja',
  'venta_anulada',
  'autorizacion_solicitada',
])
export const nivelDe = (tipo) => (ALERTAS.has(tipo) ? 'alerta' : 'info')

const DIAS_DE_CONSERVACION = 30

// Agrega al lote el registro de actividad de una acción. Se escribe en el mismo lote
// atómico que la acción, así nunca queda una acción sin su aviso (ni al revés).
// `perfil` es auth.perfil (uid, nombre y localId).
export function registrarActividad(
  lote,
  perfil,
  { tipo, categoria, mensaje, entidadId = null, cajaId = null, empleadoNombre = null },
) {
  const ref = doc(collection(db, 'locales', perfil.localId, 'actividad'))
  const datos = {
    tipo,
    categoria,
    mensaje: String(mensaje).slice(0, 200),
    uid: perfil.uid,
    autor: String(perfil.nombre ?? 'Sin nombre').slice(0, 80),
    createdAt: serverTimestamp(),
    // Fecha desde la que Firestore puede borrar el registro (política TTL).
    expiraEn: Timestamp.fromMillis(Date.now() + DIAS_DE_CONSERVACION * 24 * 60 * 60 * 1000),
  }
  if (entidadId) datos.entidadId = entidadId
  if (cajaId) datos.cajaId = cajaId
  if (empleadoNombre) datos.empleadoNombre = empleadoNombre
  lote.set(ref, datos)
}
