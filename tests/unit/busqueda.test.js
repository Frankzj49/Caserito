import { describe, expect, it } from 'vitest'
import { moverSeleccion } from '../../src/utils/busqueda'

describe('moverSeleccion', () => {
  const ids = ['a', 'b', 'c']

  it('sin nada marcado, abajo va al primero y arriba al último', () => {
    expect(moverSeleccion(ids, null, 1)).toBe('a')
    expect(moverSeleccion(ids, null, -1)).toBe('c')
  })

  it('avanza, retrocede y da la vuelta en los extremos', () => {
    expect(moverSeleccion(ids, 'a', 1)).toBe('b')
    expect(moverSeleccion(ids, 'b', -1)).toBe('a')
    expect(moverSeleccion(ids, 'c', 1)).toBe('a')
    expect(moverSeleccion(ids, 'a', -1)).toBe('c')
  })

  it('si el marcado ya no está en la lista, empieza de nuevo', () => {
    expect(moverSeleccion(ids, 'x', 1)).toBe('a')
  })

  it('sin resultados no marca nada', () => {
    expect(moverSeleccion([], 'a', 1)).toBeNull()
  })
})
