import { describe, expect, it } from 'vitest'
import { gramosAKilos, importe, leerCantidadDeStock, leerPeso, textoCantidad, textoConUnidad } from '../../src/utils/cantidad'
import {
  agregarAlCarro,
  aplicarDescuento,
  cambiarCantidad,
  interpretarCantidad,
  quitarDelCarro,
  subtotalDeLinea,
  totalesDeCarro,
} from '../../src/utils/venta'

const fruta = { id: 'f1', nombre: 'Fruta', precio: 1800, porPeso: true, codigos: ['INT-000002'] }
const pan = { id: 'p2', nombre: 'Pan', precio: 300, codigos: ['INT-000001'] }

describe('Peso escrito en kilos', () => {
  it('acepta coma o punto y devuelve gramos enteros exactos', () => {
    expect(leerPeso('0,5')).toBe(500)
    expect(leerPeso('0.5')).toBe(500)
    expect(leerPeso(',5')).toBe(500)
    expect(leerPeso(' 0,35 ')).toBe(350)
    expect(leerPeso('1,235')).toBe(1235)
    expect(leerPeso('2')).toBe(2000)
    expect(leerPeso('0,001')).toBe(1)
    expect(leerPeso('50')).toBe(50000)
  })

  it('rechaza lo que no es un peso, más de 3 decimales, más de 50 kg y los códigos de barras', () => {
    for (const t of ['', ',', '-1', 'abc', '1,2,3', '0,1234', '50,001', '350', '7800000000011', null]) {
      expect(leerPeso(t)).toBe(null)
    }
  })

  it('ida y vuelta: todo peso al gramo se lee igual que se muestra', () => {
    for (let g = 0; g <= 50000; g++) if (leerPeso(gramosAKilos(g)) !== g) throw new Error(`Falla en ${g}`)
  })

  it('el stock admite pesos grandes y, por unidad, solo enteros', () => {
    expect(leerCantidadDeStock('1200', true)).toBe(1200000)
    expect(leerCantidadDeStock('0', true)).toBe(0)
    expect(leerCantidadDeStock('12', false)).toBe(12)
    expect(leerCantidadDeStock(0, false)).toBe(0)
    for (const t of ['1.5', '-1', '', null]) expect(leerCantidadDeStock(t, false)).toBe(null)
  })

  it('muestra kilos sin separador de miles, y unidades como antes', () => {
    expect(textoCantidad(350, true)).toBe('0,35 kg')
    expect(textoCantidad(1200000, true)).toBe('1200 kg')
    expect(textoCantidad(3, undefined)).toBe('3')
    expect(textoConUnidad(3, false)).toBe('3 unidad(es)')
    expect(textoConUnidad(500, true)).toBe('0,5 kg')
  })
})

describe('Venta por peso', () => {
  it('cobra el precio por kilo y redondea al peso más cercano', () => {
    expect(importe(1800, 500, true)).toBe(900)
    expect(importe(1990, 335, true)).toBe(667) // 666,65
    expect(importe(300, 3, false)).toBe(900)
  })

  it('mezcla unidades y kilos con un total entero', () => {
    const carro = []
    agregarAlCarro(carro, fruta, 335) // 603
    agregarAlCarro(carro, pan, 2) // 600
    const t = totalesDeCarro(carro)
    expect(t.total).toBe(1203)
    expect(t.neto + t.iva).toBe(1203)
  })

  it('volver a pesar el mismo producto suma el peso en la misma línea', () => {
    const carro = []
    agregarAlCarro(carro, fruta, 500)
    agregarAlCarro(carro, fruta, 350)
    expect(carro).toHaveLength(1)
    expect(carro[0].cantidad).toBe(850)
  })

  it('el cambio de peso respeta los límites y queda registrado en gramos', () => {
    const carro = []
    const cambios = []
    agregarAlCarro(carro, fruta, 500)
    expect(cambiarCantidad(carro, 'f1', 50001, cambios)).toBe(false)
    expect(cambiarCantidad(carro, 'f1', 0, cambios)).toBe(false)
    expect(cambiarCantidad(carro, 'f1', 350, cambios)).toBe(true)
    expect(cambios).toEqual([{ productoId: 'f1', nombre: 'Fruta', de: 500, a: 350, porPeso: true }])
  })

  it('el campo del carro lee kilos en la fruta y unidades en el resto', () => {
    const [f, p] = [{ precio: 1800, porPeso: true }, { precio: 300 }]
    expect(interpretarCantidad('0,35', [pan], f)).toEqual({ cantidad: 350 })
    expect(interpretarCantidad('0', [pan], f)).toBe(null)
    expect(interpretarCantidad('350', [pan], f)).toBe(null)
    expect(interpretarCantidad('INT-000001', [pan], f)).toEqual({ producto: pan })
    expect(interpretarCantidad('0,35', [pan], p)).toBe(null)
  })

  it('no acepta un peso que valga menos de $1', () => {
    expect(interpretarCantidad('0,001', [], { precio: 300, porPeso: true })).toBe(null)
  })

  it('el descuento no supera lo que vale la línea', () => {
    const carro = []
    agregarAlCarro(carro, fruta, 500) // 900
    expect(aplicarDescuento(carro, 'f1', 901)).toBe(false)
    expect(aplicarDescuento(carro, 'f1', 100)).toBe(true)
    expect(subtotalDeLinea(carro[0])).toBe(800)
  })

  it('al quitarlo queda anotado que la cantidad son gramos', () => {
    const carro = []
    const quitados = []
    agregarAlCarro(carro, fruta, 500)
    quitarDelCarro(carro, 'f1', quitados)
    expect(quitados).toEqual([{ productoId: 'f1', nombre: 'Fruta', cantidad: 500, porPeso: true }])
  })
})
