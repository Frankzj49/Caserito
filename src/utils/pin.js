// PIN de los empleados: PBKDF2-SHA256, 100.000 iteraciones y sal propia por empleado.
// Los mismos parámetros usa el script de datos de ejemplo.
const ITERACIONES = 100_000
const aHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')

export const pinValido = (pin) => /^\d{4}$/.test(pin)

export function generarSal() {
  return aHex(crypto.getRandomValues(new Uint8Array(16)))
}

export async function hashPin(pin, sal) {
  const texto = new TextEncoder()
  const base = await crypto.subtle.importKey('raw', texto.encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: texto.encode(sal), iterations: ITERACIONES, hash: 'SHA-256' },
    base,
    256,
  )
  return aHex(bits)
}

// Busca entre los empleados dados a quién pertenece un PIN (o null si nadie lo usa).
// Como cada empleado tiene su propia sal, hay que probarlo contra cada uno.
export async function empleadoConPin(pin, empleados, ignorarId = null) {
  for (const e of empleados) {
    if (e.id === ignorarId || !e.pinSalt || !e.pinHash) continue
    if ((await hashPin(pin, e.pinSalt)) === e.pinHash) return e
  }
  return null
}
