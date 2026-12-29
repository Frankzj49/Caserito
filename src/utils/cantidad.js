// Cantidades de productos, SIN dependencias de Firebase ni de Vue.
// - Producto normal: unidades enteras.
// - Producto que se vende por peso (`porPeso: true`): GRAMOS enteros. En pantalla siempre
//   se ven kilos. Con decimales el stock acumularía errores de redondeo (0,1 + 0,2 ≠ 0,3).
// El precio de un producto por peso es el precio de 1 kilo.

export const GRAMOS_POR_KILO = 1000
// Tope por línea de venta: escribir 350 pensando en gramos no debe cobrar 350 kilos.
export const MAX_GRAMOS = 50 * GRAMOS_POR_KILO
export const MAX_GRAMOS_STOCK = 99_999 * GRAMOS_POR_KILO

// Sin separador de miles: "1.200" se podría leer como 1,2 kilos.
const kilos = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3, useGrouping: false })

// 350 -> "0,35"
export const gramosAKilos = (gramos) => kilos.format(gramos / GRAMOS_POR_KILO)

// Lo que escribe la persona, en kilos y con coma o punto decimal -> gramos enteros.
// Devuelve null si no es un peso, si tiene más de 3 decimales o si supera el máximo.
export function leerPeso(texto, maximo = MAX_GRAMOS) {
  const m = /^(\d{0,5})(?:[.,](\d{0,3}))?$/.exec(String(texto ?? '').trim())
  if (!m || !(m[1] || m[2])) return null
  // Se arma con las cifras, sin multiplicar decimales, para que el resultado sea exacto.
  const gramos = Number(m[1] || 0) * GRAMOS_POR_KILO + Number((m[2] ?? '').padEnd(3, '0'))
  return gramos <= maximo ? gramos : null
}

// Cantidad de stock escrita en un formulario -> entero (unidades o gramos), o null.
export function leerCantidadDeStock(texto, porPeso) {
  if (porPeso) return leerPeso(texto, MAX_GRAMOS_STOCK)
  if (texto === '' || texto === null || texto === undefined) return null
  const n = Number(texto)
  return Number.isInteger(n) && n >= 0 ? n : null
}

// "3" o "0,35 kg"
export const textoCantidad = (cantidad, porPeso) =>
  porPeso ? `${gramosAKilos(cantidad)} kg` : String(cantidad)

// "3 unidad(es)" o "0,35 kg"
export const textoConUnidad = (cantidad, porPeso) =>
  porPeso ? textoCantidad(cantidad, true) : `${cantidad} unidad(es)`

// Precio × cantidad en pesos enteros (en los productos por peso se redondea al peso más cercano).
export const importe = (precio, cantidad, porPeso) =>
  porPeso ? Math.round((precio * cantidad) / GRAMOS_POR_KILO) : precio * cantidad
