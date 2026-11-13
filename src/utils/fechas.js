// Milisegundos de una marca de tiempo de Firestore (o de una fecha).
export function msDe(valor) {
  if (!valor) return 0
  if (typeof valor.toMillis === 'function') return valor.toMillis()
  if (valor instanceof Date) return valor.getTime()
  return Number(valor) || 0
}

export const horaCorta = (ms) =>
  new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })

export const fechaHora = (ms) =>
  new Date(ms).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })
