import { describe, expect, it } from 'vitest'
import {
  MARGEN_RECIBIDO,
  agregarAlCarro,
  aplicarDescuento,
  buscarPorCodigo,
  cambiarCantidad,
  cambiarPrecioLinea,
  efectivoEsperado,
  interpretarCantidad,
  numeroDeVenta,
  quitarDelCarro,
  recibidoExcesivo,
  resumenDeMovimientos,
  resumenDeVentas,
  subtotalDeLinea,
  totalesDeCarro,
  vueltoDe,
} from '../../src/utils/venta'
import { normalizarEntrada } from '../../src/utils/monto'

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

  it('guarda el precio original y parte sin descuento', () => {
    const carro = []
    agregarAlCarro(carro, bebida)
    expect(carro[0].precioOriginal).toBe(1800)
    expect(carro[0].descuento).toBe(0)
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

describe('Tope del efectivo recibido', () => {
  it('acepta el pago exacto y hasta el total más el margen', () => {
    expect(recibidoExcesivo(4500, 4500)).toBe(false)
    expect(recibidoExcesivo(4500, 20000)).toBe(false)
    expect(recibidoExcesivo(4500, 4500 + MARGEN_RECIBIDO)).toBe(false)
  })

  it('rechaza desde un peso por encima del margen', () => {
    expect(recibidoExcesivo(4500, 4500 + MARGEN_RECIBIDO + 1)).toBe(true)
  })

  it('rechaza un código de 13 cifras, también recortado por el campo o pegado a otro monto', () => {
    expect(recibidoExcesivo(4500, 7800000000011)).toBe(true)
    expect(recibidoExcesivo(4500, normalizarEntrada('7800000000011'))).toBe(true)
    expect(recibidoExcesivo(4500, normalizarEntrada('50007800000000011'))).toBe(true)
  })

  it('un campo vacío no cuenta como excesivo', () => {
    expect(recibidoExcesivo(4500, NaN)).toBe(false)
  })
})

describe('Lectura de códigos', () => {
  const corto = { id: 'p3', nombre: 'Chicle', precio: 100, codigos: ['00001234'] }
  const productos = [bebida, pan, corto, { id: 'p4', nombre: 'Sin códigos', precio: 1 }]

  it('busca por código exacto, sin distinguir mayúsculas', () => {
    expect(buscarPorCodigo(productos, ' int-000001 ')).toBe(pan)
    expect(buscarPorCodigo(productos, '780000000001')).toBe(null)
    expect(buscarPorCodigo(productos, '')).toBe(null)
  })

  it('en Cantidad distingue una cantidad de un código escaneado', () => {
    expect(interpretarCantidad('12', productos)).toEqual({ cantidad: 12 })
    expect(interpretarCantidad('9999', productos)).toEqual({ cantidad: 9999 })
    expect(interpretarCantidad('7800000000011', productos)).toEqual({ producto: bebida })
    expect(interpretarCantidad('INT-000001', productos)).toEqual({ producto: pan })
    expect(interpretarCantidad('00001234', productos)).toEqual({ producto: corto })
  })

  it('en Cantidad rechaza lo que no es cantidad ni código conocido', () => {
    for (const t of ['', '0', '-1', '1.5', '10000', '7899999999999', 'abc']) {
      expect(interpretarCantidad(t, productos)).toBe(null)
    }
  })
})

describe('Descuento en pesos sobre un producto', () => {
  it('descuenta de la línea y baja el total', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 2) // 3.600
    expect(aplicarDescuento(carro, 'p1', 600)).toBe(true)
    expect(subtotalDeLinea(carro[0])).toBe(3000)
    expect(totalesDeCarro(carro).total).toBe(3000)
  })

  it('rechaza descuentos en cero, negativos, decimales o mayores que la línea', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 1) // 1.800
    expect(aplicarDescuento(carro, 'p1', 0)).toBe(false)
    expect(aplicarDescuento(carro, 'p1', -100)).toBe(false)
    expect(aplicarDescuento(carro, 'p1', 99.5)).toBe(false)
    expect(aplicarDescuento(carro, 'p1', 1801)).toBe(false)
    expect(aplicarDescuento(carro, 'p1', 1800)).toBe(true)
    expect(aplicarDescuento(carro, 'otro', 100)).toBe(false)
  })

  it('cambiar la cantidad quita el descuento: se aprobó para la cantidad anterior', () => {
    for (const nueva of [1, 4]) {
      const carro = []
      agregarAlCarro(carro, bebida, 3) // 5.400
      aplicarDescuento(carro, 'p1', 4000)
      expect(cambiarCantidad(carro, 'p1', nueva, [])).toBe(true)
      expect(carro[0].descuento).toBe(0)
      expect(subtotalDeLinea(carro[0])).toBe(1800 * nueva)
    }
  })

  it('volver a escanear el producto también quita su descuento, sin tocar otras líneas', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 1)
    agregarAlCarro(carro, pan, 2)
    aplicarDescuento(carro, 'p1', 500)
    aplicarDescuento(carro, 'p2', 100)
    agregarAlCarro(carro, bebida)
    expect(carro[0].descuento).toBe(0)
    expect(carro[1].descuento).toBe(100)
  })

  it('un cambio de cantidad inválido conserva el descuento', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 2)
    aplicarDescuento(carro, 'p1', 500)
    expect(cambiarCantidad(carro, 'p1', 0, [])).toBe(false)
    expect(cambiarCantidad(carro, 'p1', 2, [])).toBe(false)
    expect(carro[0].descuento).toBe(500)
  })
})

describe('Cambio de precio en la venta', () => {
  it('usa el nuevo precio pero recuerda el original', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 2)
    expect(cambiarPrecioLinea(carro, 'p1', 1500)).toBe(true)
    expect(carro[0].precio).toBe(1500)
    expect(carro[0].precioOriginal).toBe(1800)
    expect(totalesDeCarro(carro).total).toBe(3000)
  })

  it('rechaza precios inválidos o iguales al actual', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 1)
    expect(cambiarPrecioLinea(carro, 'p1', 0)).toBe(false)
    expect(cambiarPrecioLinea(carro, 'p1', -5)).toBe(false)
    expect(cambiarPrecioLinea(carro, 'p1', 10.5)).toBe(false)
    expect(cambiarPrecioLinea(carro, 'p1', 1800)).toBe(false)
    expect(cambiarPrecioLinea(carro, 'p1', 100_000_000)).toBe(false)
    expect(cambiarPrecioLinea(carro, 'otro', 500)).toBe(false)
  })

  it('un precio menor ajusta el descuento para que no supere la línea', () => {
    const carro = []
    agregarAlCarro(carro, bebida, 1)
    aplicarDescuento(carro, 'p1', 1500)
    cambiarPrecioLinea(carro, 'p1', 1000)
    expect(carro[0].descuento).toBe(1000)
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

  it('una venta anulada deja de contar en el efectivo esperado', () => {
    const antes = resumenDeVentas([{ estado: 'completada', metodoPago: 'efectivo', total: 4500 }])
    const despues = resumenDeVentas([{ estado: 'anulada', metodoPago: 'efectivo', total: 4500 }])
    const vacio = resumenDeMovimientos([])
    expect(efectivoEsperado(10000, antes, vacio)).toBe(14500)
    expect(efectivoEsperado(10000, despues, vacio)).toBe(10000)
  })

  it('sin ventas ni movimientos, lo esperado es el monto inicial', () => {
    expect(efectivoEsperado(25000, resumenDeVentas([]), resumenDeMovimientos([]))).toBe(25000)
  })
})
