import { describe, expect, it } from 'vitest'
import {
  agregarAlCarro,
  cambiarCantidad,
  efectivoEsperado,
  numeroDeVenta,
  quitarDelCarro,
  resumenDeMovimientos,
  resumenDeVentas,
  totalesDeCarro,
  vueltoDe,
} from '../../src/utils/venta'

const bebida = { id: 'p1', nombre: 'Bebida', precio: 1800, codigos: ['7800000000011'] }
const pan = { id: 'p2', nombre: 'Pan batido', precio: 300, codigos: ['INT-000001'] }

describe('Carro y totales', () => {
  it('suma los productos y extrae el IVA del total (el precio ya lo incluye)', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 2)
    agregarAlCarro(carro, pan, 3)
    expect(totalesDeCarro(carro)).toEqual({ total: 4500, neto: 3782, iva: 718 })
  })

  it('neto + IVA siempre suma el total, con montos enteros', () => {
    for (const total of [1, 99, 119, 1000, 1999, 2500, 123457]) {
      const t = totalesDeCarro([{ precio: total, cantidad: 1 }])
      expect(t.neto + t.iva).toBe(total)
      expect(Number.isInteger(t.neto)).toBe(true)
      expect(Number.isInteger(t.iva)).toBe(true)
    }
  })

  it('un mismo producto escaneado dos veces suma la cantidad en una sola línea', () => {
    const carro = []
    agregarAlCarro(carro, bebida)
    agregarAlCarro(carro, bebida)
    expect(carro).toHaveLength(1)
    expect(carro[0].cantidad).toBe(2)
  })

  it('el cambio manual de cantidad respeta el mínimo de 1 y queda registrado', () => {
    const carro = []
    const cambios = []
    agregarAlCarro(carro, bebida, 5)
    expect(cambiarCantidad(carro, 'p1', 0, cambios)).toBe(false)
    expect(cambiarCantidad(carro, 'p1', -2, cambios)).toBe(false)
    expect(cambiarCantidad(carro, 'p1', 1.5, cambios)).toBe(false)
    expect(cambiarCantidad(carro, 'p1', 5, cambios)).toBe(false)
    expect(cambiarCantidad(carro, 'p1', 2, cambios)).toBe(true)
    expect(carro[0].cantidad).toBe(2)
    expect(cambios).toEqual([{ productoId: 'p1', nombre: 'Bebida', de: 5, a: 2 }])
  })

  it('quitar un producto lo registra', () => {
    const carro = []
    const quitados = []
    agregarAlCarro(carro, bebida, 2)
    expect(quitarDelCarro(carro, 'p1', quitados)).toBe(true)
    expect(carro).toHaveLength(0)
    expect(quitados).toEqual([{ productoId: 'p1', nombre: 'Bebida', cantidad: 2 }])
    expect(quitarDelCarro(carro, 'p1', quitados)).toBe(false)
  })

  it('el número de venta lleva el prefijo de la caja y 4 dígitos', () => {
    expect(numeroDeVenta('C1', 1)).toBe('C1-0001')
    expect(numeroDeVenta('C2', 42)).toBe('C2-0042')
    expect(numeroDeVenta('C1', 12345)).toBe('C1-12345')
  })

  it('el vuelto es lo recibido menos el total', () => {
    expect(vueltoDe(4500, 5000)).toBe(500)
    expect(vueltoDe(4500, 4500)).toBe(0)
  })
})

describe('Efectivo del turno', () => {
  const ventas = [
    { estado: 'completada', metodoPago: 'efectivo', total: 4500 },
    { estado: 'completada', metodoPago: 'tarjeta', total: 3000 },
    { estado: 'completada', metodoPago: 'efectivo', total: 1500 },
    { estado: 'anulada', metodoPago: 'efectivo', total: 9999 },
  ]

  it('resume las ventas sin contar las anuladas', () => {
    expect(resumenDeVentas(ventas)).toEqual({ cantidad: 3, total: 9000, efectivo: 6000, tarjeta: 3000 })
  })

  it('suma ingresos y retiros por separado', () => {
    const movs = [
      { tipo: 'retiro', monto: 20000 },
      { tipo: 'ingreso', monto: 5000 },
      { tipo: 'retiro', monto: 3000 },
    ]
    expect(resumenDeMovimientos(movs)).toEqual({ ingresos: 5000, retiros: 23000 })
  })

  it('el efectivo esperado = inicial + ventas en efectivo + ingresos - retiros (la tarjeta no cuenta)', () => {
    const rv = resumenDeVentas(ventas)
    const rm = resumenDeMovimientos([
      { tipo: 'retiro', monto: 20000 },
      { tipo: 'ingreso', monto: 5000 },
    ])
    expect(efectivoEsperado(30000, rv, rm)).toBe(30000 + 6000 + 5000 - 20000)
  })

  it('sin ventas ni movimientos, lo esperado es el monto inicial', () => {
    expect(efectivoEsperado(25000, resumenDeVentas([]), resumenDeMovimientos([]))).toBe(25000)
  })
})
