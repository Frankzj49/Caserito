// Lógica de ventas y de efectivo SIN dependencias de Firebase ni de Vue
// (así se puede probar sola). Todos los montos son pesos chilenos enteros.

export const IVA = 0.19
export const MAX_LINEAS = 40
export const MAX_PRECIO = 99_999_999

// Subtotal de una línea: precio × cantidad, menos el descuento en pesos (si lo hay).
export const subtotalDeLinea = (l) => l.precio * l.cantidad - (l.descuento ?? 0)

// Los precios ya incluyen IVA: el total es la suma y el IVA se extrae hacia atrás.
export function totalesDeCarro(carro) {
  const total = carro.reduce((suma, l) => suma + subtotalDeLinea(l), 0)
  const neto = Math.round(total / (1 + IVA))
  return { total, neto, iva: total - neto }
}

// Número de venta de una caja: C1-0001, C1-0002...
export function numeroDeVenta(prefijo, secuencia) {
  return `${prefijo}-${String(secuencia).padStart(4, '0')}`
}

// Si el producto ya está en el carro sube su cantidad, y por eso pierde el descuento
// (ver cambiarCantidad).
export function agregarAlCarro(carro, producto, cantidad = 1) {
  const existente = carro.find((l) => l.productoId === producto.id)
  if (existente) {
    existente.cantidad += cantidad
    existente.descuento = 0
    return
  }
  carro.push({
    productoId: producto.id,
    nombre: producto.nombre,
    precio: producto.precio,
    precioOriginal: producto.precio,
    descuento: 0,
    cantidad,
    codigo: (producto.codigos ?? [])[0] ?? null,
  })
}

// El descuento nunca puede superar el subtotal bruto de la línea.
const ajustarDescuento = (linea) => {
  const bruto = linea.precio * linea.cantidad
  if ((linea.descuento ?? 0) > bruto) linea.descuento = bruto
}

// Cambio manual de cantidad (mínimo 1). Cada cambio queda registrado en `cambios`.
// El descuento se quita: el administrador lo aprobó para la cantidad anterior.
export function cambiarCantidad(carro, productoId, nueva, cambios) {
  const linea = carro.find((l) => l.productoId === productoId)
  if (!linea) return false
  if (!Number.isInteger(nueva) || nueva < 1 || nueva > 9999 || nueva === linea.cantidad) return false
  cambios.push({ productoId, nombre: linea.nombre, de: linea.cantidad, a: nueva })
  linea.cantidad = nueva
  linea.descuento = 0
  return true
}

// Descuento en pesos sobre un producto (de toda la línea). Requiere autorización.
export function aplicarDescuento(carro, productoId, monto) {
  const linea = carro.find((l) => l.productoId === productoId)
  if (!linea) return false
  const bruto = linea.precio * linea.cantidad
  if (!Number.isInteger(monto) || monto < 1 || monto > bruto) return false
  linea.descuento = monto
  return true
}

// Otro precio por unidad para un producto en esta venta. Requiere autorización.
export function cambiarPrecioLinea(carro, productoId, nuevoPrecio) {
  const linea = carro.find((l) => l.productoId === productoId)
  if (!linea) return false
  if (!Number.isInteger(nuevoPrecio) || nuevoPrecio < 1 || nuevoPrecio > MAX_PRECIO) return false
  if (nuevoPrecio === linea.precio) return false
  linea.precio = nuevoPrecio
  ajustarDescuento(linea)
  return true
}

// Quitar un producto del carro. Queda registrado en `quitados`. Requiere autorización.
export function quitarDelCarro(carro, productoId, quitados) {
  const i = carro.findIndex((l) => l.productoId === productoId)
  if (i < 0) return false
  quitados.push({ productoId, nombre: carro[i].nombre, cantidad: carro[i].cantidad })
  carro.splice(i, 1)
  return true
}

export const vueltoDe = (total, recibido) => recibido - total

// Totales de las ventas de un turno (las anuladas no cuentan).
export function resumenDeVentas(ventas) {
  const r = { cantidad: 0, total: 0, efectivo: 0, tarjeta: 0 }
  for (const v of ventas) {
    if (v.estado === 'anulada') continue
    r.cantidad += 1
    r.total += v.total
    if (v.metodoPago === 'efectivo') r.efectivo += v.total
    else if (v.metodoPago === 'tarjeta') r.tarjeta += v.total
  }
  return r
}

export function resumenDeMovimientos(movimientos) {
  const r = { ingresos: 0, retiros: 0 }
  for (const m of movimientos) {
    if (m.tipo === 'ingreso') r.ingresos += m.monto
    else if (m.tipo === 'retiro') r.retiros += m.monto
  }
  return r
}

// Efectivo que debería haber en la caja: inicial + ventas en efectivo + ingresos - retiros.
// (En una venta en efectivo entra el total: el vuelto ya se descontó del dinero recibido.)
export function efectivoEsperado(montoInicial, resumenVentas, resumenMovs) {
  return montoInicial + resumenVentas.efectivo + resumenMovs.ingresos - resumenMovs.retiros
}
