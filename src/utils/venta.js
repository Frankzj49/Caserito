// Lógica de ventas y de efectivo SIN dependencias de Firebase ni de Vue
// (así se puede probar sola). Todos los montos son pesos chilenos enteros.

import { MAX_GRAMOS, importe, leerPeso } from './cantidad'

export const IVA = 0.19
export const MAX_LINEAS = 40
export const MAX_PRECIO = 99_999_999
export const MAX_CANTIDAD = 9999
// Vuelto máximo razonable. Un código de barras leído por error en «Efectivo recibido»
// supera de lejos este margen, y así no se registra como si fuera dinero.
export const MARGEN_RECIBIDO = 50_000 // el billete mayor es de $20.000: este margen deja holgura a pagos reales

// Precio × cantidad de una línea, sin descuento. Si se vende por peso, la cantidad son gramos.
export const brutoDeLinea = (l) => importe(l.precio, l.cantidad, l.porPeso)

// Subtotal de una línea: el bruto menos el descuento en pesos (si lo hay).
export const subtotalDeLinea = (l) => brutoDeLinea(l) - (l.descuento ?? 0)

// Unidades (1 a 9.999) o gramos (hasta 50 kilos, y que valgan al menos $1).
export function cantidadValida(linea, cantidad) {
  if (!Number.isInteger(cantidad) || cantidad < 1) return false
  if (!linea.porPeso) return cantidad <= MAX_CANTIDAD
  return cantidad <= MAX_GRAMOS && importe(linea.precio, cantidad, true) >= 1
}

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
// (ver cambiarCantidad). En un producto por peso, `cantidad` son los gramos.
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
    porPeso: producto.porPeso === true,
    codigo: (producto.codigos ?? [])[0] ?? null,
  })
}

// El descuento nunca puede superar el subtotal bruto de la línea.
const ajustarDescuento = (linea) => {
  const bruto = brutoDeLinea(linea)
  if ((linea.descuento ?? 0) > bruto) linea.descuento = bruto
}

// En los registros, `porPeso` indica que la cantidad está en gramos.
const marcaDePeso = (l) => (l.porPeso ? { porPeso: true } : {})

// Cambio manual de cantidad (mínimo 1). Cada cambio queda registrado en `cambios`.
// El descuento se quita: el administrador lo aprobó para la cantidad anterior.
export function cambiarCantidad(carro, productoId, nueva, cambios) {
  const linea = carro.find((l) => l.productoId === productoId)
  if (!linea) return false
  if (!cantidadValida(linea, nueva) || nueva === linea.cantidad) return false
  cambios.push({ productoId, nombre: linea.nombre, de: linea.cantidad, a: nueva, ...marcaDePeso(linea) })
  linea.cantidad = nueva
  linea.descuento = 0
  return true
}

// Descuento en pesos sobre un producto (de toda la línea). Requiere autorización.
export function aplicarDescuento(carro, productoId, monto) {
  const linea = carro.find((l) => l.productoId === productoId)
  if (!linea) return false
  const bruto = brutoDeLinea(linea)
  if (!Number.isInteger(monto) || monto < 1 || monto > bruto) return false
  linea.descuento = monto
  return true
}

// Otro precio (por unidad o por kilo) para un producto en esta venta. Requiere autorización.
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
  const { nombre, cantidad } = carro[i]
  quitados.push({ productoId, nombre, cantidad, ...marcaDePeso(carro[i]) })
  carro.splice(i, 1)
  return true
}

export const vueltoDe = (total, recibido) => recibido - total

export const recibidoExcesivo = (total, recibido) => recibido > total + MARGEN_RECIBIDO

const normalizarCodigo = (texto) => String(texto).trim().toLowerCase()

export function buscarPorCodigo(productos, texto) {
  const t = normalizarCodigo(texto)
  if (!t) return null
  return productos.find((p) => (p.codigos ?? []).some((c) => normalizarCodigo(c) === t)) ?? null
}

// Qué se escribió en el campo Cantidad: una cantidad (hasta 4 cifras; en `linea` por peso, los
// kilos, que se devuelven en gramos) o, si el lector
// escaneó con el cursor ahí, el código de un producto.
// Devuelve { cantidad }, { producto } o null si no es ninguna de las dos.
export function interpretarCantidad(texto, productos, linea = {}) {
  const t = String(texto).trim()
  if (linea.porPeso) {
    const gramos = leerPeso(t)
    if (gramos !== null) return cantidadValida(linea, gramos) ? { cantidad: gramos } : null
  } else if (/^\d{1,4}$/.test(t)) {
    const cantidad = Number(t)
    return cantidad >= 1 && cantidad <= MAX_CANTIDAD ? { cantidad } : null
  }
  const producto = buscarPorCodigo(productos, t)
  return producto ? { producto } : null
}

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
