// Alfabeto sin caracteres que se confunden al leerlos (0/O, 1/l/I).
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// Entero aleatorio uniforme en [0, max) sin sesgo.
function enteroAleatorio(max) {
  const limite = Math.floor(0x100000000 / max) * max
  const buffer = new Uint32Array(1)
  do {
    crypto.getRandomValues(buffer)
  } while (buffer[0] >= limite)
  return buffer[0] % max
}

const caracteres = (n) =>
  Array.from({ length: n }, () => ALFABETO[enteroAleatorio(ALFABETO.length)]).join('')

// Contraseña segura y legible: 3 grupos de 4 (12 caracteres, unos 70 bits), p. ej. "k7Xp-9mQd-Tn2w".
export function generarClave() {
  return [caracteres(4), caracteres(4), caracteres(4)].join('-')
}

// Correo interno de una caja. El dominio ".invalid" está reservado y nunca recibe mensajes.
export function correoDeCaja(localId, prefijo) {
  const local = String(localId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${prefijo.toLowerCase()}-${local}-${caracteres(4).toLowerCase()}@caja.invalid`
}
