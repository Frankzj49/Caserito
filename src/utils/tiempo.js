// "hace 5 min", "hace 2 h"... a partir de una marca de tiempo en milisegundos.
export function haceCuanto(ms, ahora = Date.now()) {
  if (!ms) return ''
  const seg = Math.max(0, Math.round((ahora - ms) / 1000))
  if (seg < 60) return 'hace unos segundos'
  const min = Math.floor(seg / 60)
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  if (d < 7) return `hace ${d} ${d === 1 ? 'día' : 'días'}`
  return new Date(ms).toLocaleDateString('es-CL')
}
