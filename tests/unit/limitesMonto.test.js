import { describe, expect, it } from 'vitest'
import {
  LIMITE_DIFERENCIA_CIERRE,
  LIMITE_EFECTIVO_INICIAL,
  LIMITE_MOVIMIENTO,
  montoExcede,
  normalizarEntrada,
} from '../../src/utils/monto'

describe('Límites de monto (protección frente al lector de códigos)', () => {
  it('un monto igual al límite no pide confirmación; uno más alto, sí', () => {
    expect(montoExcede(LIMITE_MOVIMIENTO, LIMITE_MOVIMIENTO)).toBe(false)
    expect(montoExcede(LIMITE_MOVIMIENTO + 1, LIMITE_MOVIMIENTO)).toBe(true)
  })

  it('la diferencia del cierre se mide sin importar si sobra o falta', () => {
    expect(montoExcede(-LIMITE_DIFERENCIA_CIERRE, LIMITE_DIFERENCIA_CIERRE)).toBe(false)
    expect(montoExcede(-(LIMITE_DIFERENCIA_CIERRE + 1), LIMITE_DIFERENCIA_CIERRE)).toBe(true)
    expect(montoExcede(LIMITE_DIFERENCIA_CIERRE + 1, LIMITE_DIFERENCIA_CIERRE)).toBe(true)
  })

  it('un monto vacío o que no es número no pide confirmación (ya lo rechaza la validación normal)', () => {
    expect(montoExcede('', LIMITE_MOVIMIENTO)).toBe(false)
    expect(montoExcede(NaN, LIMITE_MOVIMIENTO)).toBe(false)
    expect(montoExcede(null, LIMITE_MOVIMIENTO)).toBe(false)
  })

  it('un código de 13 cifras escrito en el campo supera todos los límites', () => {
    const escrito = normalizarEntrada('7800000000012') // el campo corta a 9 cifras: queda 780.000.000
    expect(montoExcede(escrito, LIMITE_EFECTIVO_INICIAL)).toBe(true)
    expect(montoExcede(escrito, LIMITE_MOVIMIENTO)).toBe(true)
    expect(montoExcede(escrito - 32_000, LIMITE_DIFERENCIA_CIERRE)).toBe(true)
  })

  it('los montos normales de un día de trabajo no piden confirmación', () => {
    expect(montoExcede(30_000, LIMITE_EFECTIVO_INICIAL)).toBe(false)
    expect(montoExcede(20_000, LIMITE_MOVIMIENTO)).toBe(false)
    expect(montoExcede(-1_500, LIMITE_DIFERENCIA_CIERRE)).toBe(false)
  })
})
