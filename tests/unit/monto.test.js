import { describe, expect, it } from 'vitest'
import {
  contarDigitos,
  formatearMonto,
  normalizarEntrada,
  posicionDelCursor,
} from '../../src/utils/monto'

describe('Campo de monto', () => {
  it('separa los miles con punto', () => {
    expect(formatearMonto(0)).toBe('0')
    expect(formatearMonto(999)).toBe('999')
    expect(formatearMonto(1000)).toBe('1.000')
    expect(formatearMonto(20000)).toBe('20.000')
    expect(formatearMonto(1234567)).toBe('1.234.567')
    expect(formatearMonto('5400')).toBe('5.400')
  })

  it('un valor vacío o inválido queda en blanco', () => {
    expect(formatearMonto('')).toBe('')
    expect(formatearMonto(null)).toBe('')
    expect(formatearMonto(undefined)).toBe('')
    expect(formatearMonto('abc')).toBe('')
  })

  it('la entrada ignora todo lo que no sea una cifra', () => {
    expect(normalizarEntrada('20.000')).toBe(20000)
    expect(normalizarEntrada('$ 1.234')).toBe(1234)
    expect(normalizarEntrada('12abc3')).toBe(123)
    expect(normalizarEntrada('')).toBe('')
    expect(normalizarEntrada('$')).toBe('')
  })

  it('quita los ceros a la izquierda pero conserva un cero solo', () => {
    expect(normalizarEntrada('007')).toBe(7)
    expect(normalizarEntrada('0')).toBe(0)
    expect(normalizarEntrada('000')).toBe(0)
  })

  it('limita el monto a 9 cifras', () => {
    expect(normalizarEntrada('12345678901')).toBe(123456789)
  })

  it('el cursor vuelve a la misma cifra después de reformatear', () => {
    // El usuario tenía "1.2|34" (2 cifras antes del cursor) y el texto pasa a "12.345"
    expect(posicionDelCursor('12.345', 2)).toBe(2)
    expect(posicionDelCursor('12.345', 3)).toBe(4)
    expect(posicionDelCursor('12.345', 5)).toBe(6)
    expect(posicionDelCursor('12.345', 0)).toBe(0)
    expect(contarDigitos('1.2')).toBe(2)
  })
})
