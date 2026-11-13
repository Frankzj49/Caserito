// Campo de dinero: "$ 1.234.567" (separador de miles con punto, como en Chile).
const formato = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 })
export const MAX_DIGITOS = 9

// Número entero (o texto numérico) -> "1.234.567". Vacío si no hay valor.
export function formatearMonto(valor) {
  if (valor === '' || valor === null || valor === undefined) return ''
  const n = Number(valor)
  return Number.isFinite(n) ? formato.format(n) : ''
}

// Lo que escribe la persona -> número entero (o '' si no hay cifras).
export function normalizarEntrada(texto) {
  const digitos = String(texto)
    .replace(/\D/g, '')
    .slice(0, MAX_DIGITOS)
    .replace(/^0+(?=\d)/, '')
  return digitos === '' ? '' : Number(digitos)
}

export const contarDigitos = (texto) => String(texto).replace(/\D/g, '').length

// Posición del cursor en un texto formateado, justo después de la cifra número `digitosAntes`.
export function posicionDelCursor(textoFormateado, digitosAntes) {
  let cuenta = 0
  let pos = 0
  while (pos < textoFormateado.length && cuenta < digitosAntes) {
    if (/\d/.test(textoFormateado[pos])) cuenta += 1
    pos += 1
  }
  return pos
}
