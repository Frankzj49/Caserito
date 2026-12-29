import { collection, doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { registrarActividad } from './actividad'
import { textoCantidad, textoConUnidad } from './cantidad'
import { formatoCLP } from './formato'
import { numeroDeVenta, subtotalDeLinea, totalesDeCarro } from './venta'

// Registra una venta como lo exigen las reglas de seguridad: en UN solo lote atómico se
// crea la venta, avanza el contador de la caja, baja el stock y quedan los movimientos
// y los avisos. O se guarda todo, o no se guarda nada.
export async function registrarVenta({
  perfil, // auth.perfil (uid, nombre, localId, cajaId)
  caja, // documento de la caja (id, nombre, prefijo, secuenciaVenta)
  turno,
  empleado, // { id, nombre }
  carro,
  cambios,
  quitados,
  autorizaciones = [], // [{ id, tipo }] aprobadas que se usaron en esta venta
  metodo, // 'efectivo' | 'tarjeta'
  recibido, // efectivo recibido (solo en efectivo)
  productosPorId, // Map id -> producto (para detectar stock bajo o sin registro)
}) {
  const { total, neto, iva } = totalesDeCarro(carro)
  const secuencia = (caja.secuenciaVenta ?? 0) + 1
  const numero = numeroDeVenta(caja.prefijo, secuencia)
  const esEfectivo = metodo === 'efectivo'

  const base = ['locales', perfil.localId]
  const ventaRef = doc(collection(db, ...base, 'ventas'))
  const lote = writeBatch(db)

  const venta = {
    numero,
    secuencia,
    cajaId: caja.id,
    cajaNombre: caja.nombre,
    turnoId: turno.id,
    empleadoId: empleado.id,
    empleadoNombre: empleado.nombre,
    estado: 'completada',
    metodoPago: metodo,
    neto,
    iva,
    total,
    pagoCliente: esEfectivo ? recibido : total,
    vuelto: esEfectivo ? recibido - total : 0,
    items: carro.map((l) => ({
      productoId: l.productoId,
      nombre: l.nombre,
      codigo: l.codigo ?? null,
      cantidad: l.cantidad, // unidades, o gramos si se vende por peso
      porPeso: l.porPeso === true,
      precio: l.precio,
      precioOriginal: l.precioOriginal ?? l.precio,
      descuento: l.descuento ?? 0,
      subtotal: subtotalDeLinea(l),
    })),
    cambiosCantidad: cambios,
    productosQuitados: quitados,
    autorizaciones,
    createdAt: serverTimestamp(),
  }

  lote.set(ventaRef, venta)
  lote.update(doc(db, ...base, 'cajas', caja.id), { secuenciaVenta: secuencia })

  const alertas = []
  for (const l of carro) {
    lote.update(doc(db, ...base, 'productos', l.productoId), {
      stock: increment(-l.cantidad),
      ultimaVentaId: ventaRef.id,
    })
    lote.set(doc(collection(db, ...base, 'movimientos')), {
      tipo: 'venta',
      productoId: l.productoId,
      cajaId: caja.id,
      delta: -l.cantidad,
      ventaId: ventaRef.id,
      empleadoId: empleado.id,
      createdAt: serverTimestamp(),
    })

    // Avisos solo cuando el producto cruza un umbral con esta venta.
    const p = productosPorId.get(l.productoId)
    const antes = p?.stock ?? 0
    const despues = antes - l.cantidad
    const minimo = p?.stockMinimo ?? 0
    if (antes >= 0 && despues < 0) {
      alertas.push({
        tipo: 'stock_descuadre',
        id: l.productoId,
        mensaje: `${l.nombre}: se vendieron ${textoConUnidad(-despues, l.porPeso)} sin registro`,
      })
    } else if (antes > minimo && despues >= 0 && despues <= minimo) {
      alertas.push({
        tipo: 'stock_bajo',
        id: l.productoId,
        mensaje: `Stock bajo: ${l.nombre} (quedan ${textoCantidad(despues, l.porPeso)}, mínimo ${textoCantidad(minimo, l.porPeso)})`,
      })
    }
  }

  registrarActividad(lote, perfil, {
    tipo: 'venta_registrada',
    categoria: 'ventas',
    mensaje: `Venta ${numero} por ${formatoCLP(total)} (${esEfectivo ? 'efectivo' : 'tarjeta'})`,
    entidadId: ventaRef.id,
    cajaId: caja.id,
    empleadoNombre: empleado.nombre,
  })
  for (const a of alertas) {
    registrarActividad(lote, perfil, {
      tipo: a.tipo,
      categoria: 'inventario',
      mensaje: a.mensaje,
      entidadId: a.id,
      cajaId: caja.id,
      empleadoNombre: empleado.nombre,
    })
  }

  await lote.commit()
  return { id: ventaRef.id, ...venta, createdAt: new Date() }
}
