import { describe, expect, it } from 'vitest'
import { normalizarTexto } from '../../src/utils/texto'

const encuentra = (nombre, busqueda) => normalizarTexto(nombre).includes(normalizarTexto(busqueda))

describe('Búsqueda sin tildes', () => {
  it('encuentra un nombre con tilde escribiendo sin ella', () => {
    expect(encuentra('Atún en lata 170 g', 'atun')).toBe(true)
    expect(encuentra('Azúcar 1 kg', 'azucar')).toBe(true)
    expect(encuentra('Té negro 20 bolsitas', 'te negro')).toBe(true)
  })

  it('también al revés: buscar con tilde un nombre guardado sin ella', () => {
    expect(encuentra('Azucar 1 kg', 'azúcar')).toBe(true)
  })

  it('ignora mayúsculas y los espacios de los extremos', () => {
    expect(encuentra('Atún en lata 170 g', '  ATÚN ')).toBe(true)
  })

  it('trata igual la ñ y la n, y la diéresis', () => {
    expect(normalizarTexto('Piña')).toBe('pina')
    expect(normalizarTexto('Pingüino')).toBe('pinguino')
  })

  it('iguala las dos formas de guardar una tilde (una o dos posiciones)', () => {
    expect(normalizarTexto('Atu\u0301n')).toBe(normalizarTexto('At\u00fan'))
  })

  it('no toca los códigos ni encuentra lo que no corresponde', () => {
    expect(normalizarTexto('INT-000001')).toBe('int-000001')
    expect(normalizarTexto('7800000000011')).toBe('7800000000011')
    expect(encuentra('Atún en lata 170 g', 'azucar')).toBe(false)
  })

  it('un valor vacío queda como texto vacío', () => {
    expect(normalizarTexto('')).toBe('')
    expect(normalizarTexto(null)).toBe('')
    expect(normalizarTexto(undefined)).toBe('')
  })
})
