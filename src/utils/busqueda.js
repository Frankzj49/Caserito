// Selección con flechas en los resultados del buscador (sin dependencias de Vue).
// Devuelve el id que queda marcado; `null` significa que no hay ninguno.
// Se trabaja con ids y no con posiciones: la lista puede cambiar en tiempo real.
export function moverSeleccion(ids, actual, paso) {
  if (!ids.length) return null
  const i = ids.indexOf(actual)
  if (i === -1) return paso > 0 ? ids[0] : ids[ids.length - 1]
  return ids[(i + paso + ids.length) % ids.length]
}
