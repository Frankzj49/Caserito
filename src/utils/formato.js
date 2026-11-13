// Formato de montos en pesos chilenos (los montos siempre son números enteros).
const clp = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
})

export function formatoCLP(valor) {
  return clp.format(Number.isFinite(valor) ? valor : 0)
}
