<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useAuthStore } from '../stores/auth'
import { useAutorizacion } from '../composables/useAutorizacion'
import { gramosAKilos, textoCantidad, textoConUnidad } from '../utils/cantidad'
import { formatoCLP } from '../utils/formato'
import { moverSeleccion } from '../utils/busqueda'
import { registrarVenta } from '../utils/registrarVenta'
import { normalizarTexto } from '../utils/texto'
import {
  MAX_LINEAS,
  MAX_PRECIO,
  agregarAlCarro,
  aplicarDescuento,
  brutoDeLinea,
  buscarPorCodigo,
  cambiarCantidad,
  cambiarPrecioLinea,
  interpretarCantidad,
  quitarDelCarro,
  subtotalDeLinea,
  totalesDeCarro,
} from '../utils/venta'
import CobroModal from './CobroModal.vue'
import PedirAutorizacionModal from './PedirAutorizacionModal.vue'
import PesoModal from './PesoModal.vue'
import SolicitudModal from './SolicitudModal.vue'

const props = defineProps({
  caja: { type: Object, required: true },
  turno: { type: Object, required: true },
  empleado: { type: Object, required: true },
  productos: { type: Array, required: true },
  enLinea: { type: Boolean, default: true },
})
const emit = defineEmits(['vendido', 'carro'])

const auth = useAuthStore()
const { solicitud, pedir, cancelar } = useAutorizacion()

const entrada = ref(null)
const lista = ref(null) // la lista del carro, que se desplaza sola
const buscar = ref('')
const marcadoId = ref(null) // resultado marcado con las flechas
const aviso = ref('')
const carro = ref([])
const cambios = ref([]) // cambios manuales de cantidad
const quitados = ref([]) // productos quitados (con autorización)
const autorizacionesUsadas = ref([]) // [{ id, tipo, productoId }] aprobadas que se usaron en esta venta
const formulario = ref(null) // { tipo: 'quitar' | 'vaciar' | 'descuento' | 'precio', productoId }
const pesando = ref(null) // producto por peso que espera que se escriba cuánto pesa
const cobrando = ref(false)
const procesando = ref(false)
const errorCobro = ref('')
const pendienteConfirmacion = ref(false)

const activos = computed(() => props.productos.filter((p) => p.activo !== false))
const porId = computed(() => new Map(props.productos.map((p) => [p.id, p])))
const totales = computed(() => totalesDeCarro(carro.value))

const esInterno = (c) => /^INT-\d+$/.test(c)
const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es')

const resultados = computed(() => {
  const t = normalizarTexto(buscar.value)
  if (!t) return []
  return activos.value
    .filter((p) => normalizarTexto(p.nombre).includes(t) || (p.codigos ?? []).some((c) => c.toLowerCase().includes(t)))
    .sort(porNombre)
    .slice(0, 12)
})

// Accesos rápidos: los productos sin código de barras (pan, fruta...) no se pueden escanear.
const rapidos = computed(() =>
  activos.value.filter((p) => (p.codigos ?? []).some(esInterno)).sort(porNombre).slice(0, 12),
)

const enfocar = () => nextTick(() => entrada.value?.focus())
onMounted(enfocar)
defineExpose({ enfocar })

// Al pulsar un botón (por ejemplo +), el foco queda en él y el Enter del lector lo pulsaría
// de nuevo. Si se escribe una letra o cifra fuera de un campo, el foco pasa al buscador
// antes de que el carácter se escriba, así que el código llega completo.
function alTeclear(evento) {
  if (evento.key.length !== 1 || !/[\p{L}\p{N}]/u.test(evento.key)) return
  if (evento.ctrlKey || evento.altKey || evento.metaKey) return
  if (evento.target.closest?.('input, textarea, select, [contenteditable]')) return
  if (document.querySelector('.modal')) return // también las ventanas de CajaView
  entrada.value?.focus()
  entrada.value?.select() // reemplaza un texto a medio escribir en vez de pegarle el código
}
onMounted(() => document.addEventListener('keydown', alTeclear))
onUnmounted(() => document.removeEventListener('keydown', alTeclear))

// La vista de caja necesita saber si hay una venta en curso (no se puede cambiar de
// empleado ni cerrar el turno a mitad de una venta).
watch(
  () => carro.value.length,
  (n) => {
    emit('carro', n)
    // Carro vacío = venta nueva: lo registrado hasta aquí no debe pasar a la siguiente.
    // (Lo que se quitó o vació queda en el historial de autorizaciones.)
    if (n === 0) {
      cambios.value = []
      quitados.value = []
      autorizacionesUsadas.value = []
    }
  },
  { immediate: true },
)
onUnmounted(() => emit('carro', 0))

// Al cambiar la cantidad, la línea pierde su descuento (lo hace utils/venta.js). Aquí se
// descarta también su autorización, que ya no se usa en la venta, y se avisa al cajero.
function avisarDescuentoQuitado(linea) {
  autorizacionesUsadas.value = autorizacionesUsadas.value.filter(
    (a) => !(a.tipo === 'descuento' && a.productoId === linea.productoId),
  )
  aviso.value = `Cambió la cantidad de «${linea.nombre}»: se quitó su descuento. Si corresponde, pídelo de nuevo.`
}

// Deja a la vista la línea recién agregada. Se mueve solo la lista, nunca la página.
async function mostrarLinea(productoId) {
  await nextTick()
  const ul = lista.value
  const li = ul?.children[carro.value.findIndex((l) => l.productoId === productoId)]
  if (!li) return
  const caja = ul.getBoundingClientRect()
  const linea = li.getBoundingClientRect()
  if (linea.bottom > caja.bottom) ul.scrollTop += linea.bottom - caja.bottom
  else if (linea.top < caja.top) ul.scrollTop -= caja.top - linea.top
}

const lineaDeProducto = (id) => carro.value.find((l) => l.productoId === id)

function agregar(p) {
  aviso.value = ''
  if (!lineaDeProducto(p.id) && carro.value.length >= MAX_LINEAS) {
    aviso.value = `El carro admite hasta ${MAX_LINEAS} productos distintos. Cobra esta venta y sigue con otra.`
    return
  }
  buscar.value = ''
  if (p.porPeso) pesando.value = p
  else agregarLinea(p, 1)
}

function confirmarPeso(gramos) {
  const p = pesando.value
  pesando.value = null
  agregarLinea(p, gramos)
}

function cancelarPeso() {
  pesando.value = null
  enfocar()
}

function agregarLinea(p, cantidad) {
  const existente = lineaDeProducto(p.id)
  const teniaDescuento = existente?.descuento > 0
  agregarAlCarro(carro.value, p, cantidad)
  mostrarLinea(p.id)
  if (teniaDescuento) avisarDescuentoQuitado(existente)
  else if ((p.stock ?? 0) <= 0) {
    aviso.value = `«${p.nombre}» no tiene stock registrado: se venderá igual y quedará por regularizar.`
  }
  enfocar()
}

// Flechas: marcan un resultado sin sacar el foco del buscador. Al cambiar el texto se
// desmarca, así un código escaneado nunca agrega un producto que quedó marcado antes.
const marcado = computed(() => resultados.value.find((p) => p.id === marcadoId.value) ?? null)
watch(buscar, () => (marcadoId.value = null))

function mover(paso) {
  marcadoId.value = moverSeleccion(resultados.value.map((p) => p.id), marcadoId.value, paso)
  nextTick(() => document.getElementById(`resultado-${marcadoId.value}`)?.scrollIntoView({ block: 'nearest' }))
}

// Enter: con un lector de códigos, el código llega seguido de Enter.
function alEnter() {
  if (!buscar.value.trim()) return
  if (marcado.value) {
    agregar(marcado.value)
    return
  }
  const exacto = buscarPorCodigo(activos.value, buscar.value)
  const elegido = exacto ?? (resultados.value.length === 1 ? resultados.value[0] : null)
  if (elegido) agregar(elegido)
  else aviso.value = resultados.value.length ? 'Elige un producto de la lista.' : 'No se encontró ningún producto.'
}

function modificarCantidad(linea, nueva) {
  const teniaDescuento = linea.descuento > 0
  const cambio = cambiarCantidad(carro.value, linea.productoId, nueva, cambios.value)
  if (cambio && teniaDescuento) avisarDescuentoQuitado(linea)
  return cambio
}

const CANTIDAD_NO_VALIDA = 'Cantidad no válida: escribe un número entre 1 y 9.999.'
const PESO_NO_VALIDO = 'Peso no válido: escríbelo en kilos, por ejemplo 0,35 (máximo 50 kg).'
const enCampo = (l) => (l.porPeso ? gramosAKilos(l.cantidad) : l.cantidad)

function cantidadManual(linea, evento) {
  const campo = evento.target
  const leido = interpretarCantidad(campo.value, activos.value, linea)
  if (leido?.cantidad) {
    if ([CANTIDAD_NO_VALIDA, PESO_NO_VALIDO].includes(aviso.value)) aviso.value = ''
    modificarCantidad(linea, leido.cantidad)
  }
  campo.value = enCampo(linea) // un código o un valor inválido no cambia la cantidad
  if (leido?.producto) agregar(leido.producto)
  else {
    if (!leido) aviso.value = linea.porPeso ? PESO_NO_VALIDO : CANTIDAD_NO_VALIDA
    // Tras Enter el cursor sigue aquí: se selecciona para que lo próximo reemplace el valor.
    if (document.activeElement === campo) campo.select()
  }
}

function sumar(linea, delta) {
  modificarCantidad(linea, linea.cantidad + delta)
}

// ---------- Operaciones que requieren la autorización del administrador ----------
const lineaDe = (f) => carro.value.find((l) => l.productoId === f?.productoId) ?? null

function configuracion(f) {
  const l = lineaDe(f)
  switch (f.tipo) {
    case 'quitar':
      return {
        titulo: `Quitar «${l.nombre}»`,
        descripcion: `Se quitarán ${textoConUnidad(l.cantidad, l.porPeso)} de este producto del carro.`,
        motivoObligatorio: false,
      }
    case 'vaciar':
      return {
        titulo: 'Vaciar el carro',
        descripcion: `Se quitarán ${carro.value.length} producto(s) del carro.`,
        motivoObligatorio: false,
      }
    case 'descuento':
      return {
        titulo: `Descuento en «${l.nombre}»`,
        descripcion: `Línea actual: ${textoCantidad(l.cantidad, l.porPeso)} × ${formatoCLP(l.precio)} = ${formatoCLP(brutoDeLinea(l))}.`,
        etiquetaMonto: 'Descuento en pesos',
        maxMonto: brutoDeLinea(l),
        motivoObligatorio: true,
      }
    default:
      return {
        titulo: `Cambiar el precio de «${l.nombre}»`,
        descripcion: `Precio actual: ${formatoCLP(l.precio)} por ${l.porPeso ? 'kilo' : 'unidad'}.`,
        etiquetaMonto: `Nuevo precio por ${l.porPeso ? 'kilo' : 'unidad'}`,
        maxMonto: MAX_PRECIO,
        valorInicial: l.precio,
        motivoObligatorio: true,
      }
  }
}

function configuracionSegura(f) {
  // 'vaciar' no depende de una línea; los demás sí
  if (f.tipo !== 'vaciar' && !lineaDe(f)) return null
  return configuracion(f)
}

const formularioConfig = computed(() => (formulario.value ? configuracionSegura(formulario.value) : null))

const itemDeSolicitud = (l) => ({
  nombre: l.nombre,
  cantidad: l.cantidad,
  precio: l.precio,
  ...(l.porPeso ? { porPeso: true } : {}), // la cantidad está en gramos
})

// Qué se le muestra al administrador y qué se aplica si lo aprueba.
function armarSolicitud(f, monto) {
  const l = lineaDe(f)
  if (f.tipo === 'quitar') {
    return {
      tipo: 'quitar_item',
      texto: `Quitar del carro: ${l.nombre} × ${textoCantidad(l.cantidad, l.porPeso)}`,
      items: [itemDeSolicitud(l)],
    }
  }
  if (f.tipo === 'vaciar') {
    return {
      tipo: 'quitar_item',
      texto: `Vaciar el carro (${carro.value.length} producto(s), ${formatoCLP(totales.value.total)})`,
      items: carro.value.map(itemDeSolicitud),
    }
  }
  if (f.tipo === 'descuento') {
    return {
      tipo: 'descuento',
      texto: `Descuento de ${formatoCLP(monto)} en ${l.nombre} (${textoCantidad(l.cantidad, l.porPeso)} × ${formatoCLP(l.precio)})`,
      productoId: l.productoId,
      nombre: l.nombre,
      monto,
    }
  }
  return {
    tipo: 'cambio_precio',
    texto: `Cambio de precio de ${l.nombre}: ${formatoCLP(l.precio)} → ${formatoCLP(monto)}`,
    productoId: l.productoId,
    nombre: l.nombre,
    de: l.precio,
    a: monto,
  }
}

function aplicar(f, monto) {
  if (f.tipo === 'quitar') quitarDelCarro(carro.value, f.productoId, quitados.value)
  else if (f.tipo === 'vaciar') {
    for (const l of [...carro.value]) quitarDelCarro(carro.value, l.productoId, quitados.value)
  } else if (f.tipo === 'descuento') aplicarDescuento(carro.value, f.productoId, monto)
  else cambiarPrecioLinea(carro.value, f.productoId, monto)
}

function abrirFormulario(tipo, linea = null) {
  aviso.value = ''
  if (!props.enLinea) {
    aviso.value = 'Sin conexión a Internet: no se puede pedir la autorización.'
    return
  }
  formulario.value = { tipo, productoId: linea?.productoId ?? null }
}

async function enviarSolicitud({ monto, motivo }) {
  const f = formulario.value
  const cfg = configuracionSegura(f)
  formulario.value = null
  aviso.value = ''
  if (!cfg) return

  const { tipo, ...detalle } = armarSolicitud(f, monto)
  try {
    const r = await pedir({
      perfil: auth.perfil,
      caja: props.caja,
      empleado: props.empleado,
      tipo,
      motivo,
      detalle,
      titulo: cfg.titulo,
      descripcion: detalle.texto,
    })
    if (r.estado === 'aprobada') {
      aplicar(f, monto)
      autorizacionesUsadas.value.push({ id: r.id, tipo, productoId: f.productoId })
      aviso.value = 'El administrador aprobó la solicitud.'
    } else if (r.estado === 'rechazada') {
      aviso.value = 'El administrador rechazó la solicitud.'
    } else if (r.estado === 'vencida') {
      aviso.value = 'La solicitud venció sin respuesta. Puedes pedirla de nuevo.'
    } else if (r.estado === 'error') {
      aviso.value = 'No se pudo seguir la solicitud. Revisa la conexión.'
    }
  } catch {
    aviso.value = 'No se pudo enviar la solicitud. Revisa la conexión e inténtalo de nuevo.'
  }
  enfocar()
}

async function cancelarSolicitud() {
  if (!(await cancelar())) {
    aviso.value = 'La solicitud no se pudo cancelar (quizás ya la habían respondido). El carro no cambió.'
  }
}

// ---------- Cobro ----------
function abrirCobro() {
  errorCobro.value = ''
  if (!carro.value.length) return
  if (!props.enLinea) {
    aviso.value = 'Sin conexión a Internet: no se puede registrar la venta.'
    return
  }
  cobrando.value = true
}

function terminarVenta(venta) {
  carro.value = []
  cambios.value = []
  quitados.value = []
  autorizacionesUsadas.value = []
  buscar.value = ''
  aviso.value = ''
  cobrando.value = false
  procesando.value = false
  pendienteConfirmacion.value = false
  emit('vendido', venta)
  enfocar()
}

function mensajeDeError(e) {
  return e?.code === 'permission-denied'
    ? 'La numeración de la caja cambió. Inténtalo de nuevo.'
    : 'No se pudo registrar la venta. Revisa la conexión e inténtalo de nuevo.'
}

async function confirmarCobro({ metodo, recibido }) {
  errorCobro.value = ''
  procesando.value = true

  const promesa = registrarVenta({
    perfil: auth.perfil,
    caja: props.caja,
    turno: props.turno,
    empleado: props.empleado,
    carro: carro.value,
    cambios: cambios.value,
    quitados: quitados.value,
    autorizaciones: autorizacionesUsadas.value.map(({ id, tipo }) => ({ id, tipo })),
    metodo,
    recibido,
    productosPorId: porId.value,
  })

  // Si el servidor no confirma en 15 segundos, no se permite repetir el cobro: la venta
  // podría registrarse sola al volver la conexión y quedaría duplicada.
  const espera = new Promise((resolver) => setTimeout(() => resolver('demora'), 15000))
  try {
    const resultado = await Promise.race([promesa.then((venta) => ({ venta })), espera])
    if (resultado === 'demora') {
      pendienteConfirmacion.value = true
      errorCobro.value =
        'La venta aún no se confirma. No la repitas: revisa «Ventas del turno» cuando vuelva la conexión.'
      promesa.then(terminarVenta).catch((e) => {
        pendienteConfirmacion.value = false
        procesando.value = false
        errorCobro.value = mensajeDeError(e)
      })
      return
    }
    terminarVenta(resultado.venta)
  } catch (e) {
    procesando.value = false
    errorCobro.value = mensajeDeError(e)
  }
}
</script>

<template>
  <div class="pos">
    <section class="pos__buscar">
      <label for="buscador" class="sr-only">Buscar o escanear</label>
      <input
        id="buscador"
        ref="entrada"
        v-model="buscar"
        type="search"
        autocomplete="off"
        placeholder="Escanea un código o escribe el nombre…"
        role="combobox"
        aria-autocomplete="list"
        aria-controls="resultados"
        :aria-expanded="resultados.length > 0"
        :aria-activedescendant="marcado ? `resultado-${marcado.id}` : undefined"
        @keydown.enter.prevent="alEnter"
        @keydown.down.prevent="mover(1)"
        @keydown.up.prevent="mover(-1)"
      />
      <p v-if="aviso" class="aviso-caja" role="status">{{ aviso }}</p>

      <ul v-if="resultados.length" id="resultados" class="resultados" role="listbox" aria-label="Productos encontrados">
        <li v-for="p in resultados" :key="p.id" role="presentation">
          <button
            :id="`resultado-${p.id}`"
            type="button"
            class="resultado"
            role="option"
            tabindex="-1"
            :aria-selected="p.id === marcadoId"
            @click="agregar(p)"
          >
            <span>{{ p.nombre }}</span>
            <span class="precio">{{ formatoCLP(p.precio) }}{{ p.porPeso ? ' / kg' : '' }}</span>
          </button>
        </li>
      </ul>

      <template v-else-if="!buscar && rapidos.length">
        <h3 class="subtitulo">Sin código de barras</h3>
        <div class="rapidos">
          <button v-for="p in rapidos" :key="p.id" type="button" class="secundario" @click="agregar(p)">
            {{ p.nombre }}<br /><small>{{ formatoCLP(p.precio) }}{{ p.porPeso ? ' / kg' : '' }}</small>
          </button>
        </div>
      </template>
    </section>

    <section class="pos__carro">
      <h2>Venta en curso</h2>

      <p v-if="!carro.length" class="suave">Escanea o busca un producto para empezar.</p>

      <ul v-else ref="lista" class="lineas">
        <li v-for="l in carro" :key="l.productoId" class="linea">
          <div class="linea__fila">
            <div class="linea__nombre">
              <strong>{{ l.nombre }}</strong>
              <small class="suave">
                {{ formatoCLP(l.precio) }} {{ l.porPeso ? 'por kilo' : 'c/u' }}
                <template v-if="l.precio !== l.precioOriginal"> (antes {{ formatoCLP(l.precioOriginal) }})</template>
              </small>
            </div>
            <div class="linea__cantidad">
              <button v-if="!l.porPeso" type="button" class="secundario chico" :aria-label="`Menos ${l.nombre}`" @click="sumar(l, -1)">
                −
              </button>
              <input
                :value="enCampo(l)"
                :class="{ peso: l.porPeso }"
                type="text"
                :inputmode="l.porPeso ? 'decimal' : 'numeric'"
                autocomplete="off"
                :aria-label="l.porPeso ? `Peso en kilos de ${l.nombre}` : `Cantidad de ${l.nombre}`"
                @focus="$event.target.select()"
                @click="$event.target.select()"
                @keydown.enter.prevent="cantidadManual(l, $event)"
                @change="cantidadManual(l, $event)"
              />
              <span v-if="l.porPeso">kg</span>
              <button v-else type="button" class="secundario chico" :aria-label="`Más ${l.nombre}`" @click="sumar(l, 1)">
                +
              </button>
            </div>
            <div class="linea__subtotal">{{ formatoCLP(subtotalDeLinea(l)) }}</div>
            <button
              type="button"
              class="secundario chico"
              :aria-label="`Quitar ${l.nombre}`"
              @click="abrirFormulario('quitar', l)"
            >
              ✕
            </button>
          </div>
          <div class="linea__extra">
            <small v-if="l.descuento" class="descuento">Descuento −{{ formatoCLP(l.descuento) }}</small>
            <button
              type="button"
              class="enlace"
              :aria-label="`Descuento en ${l.nombre}`"
              @click="abrirFormulario('descuento', l)"
            >
              Descuento
            </button>
            <button
              type="button"
              class="enlace"
              :aria-label="`Cambiar precio de ${l.nombre}`"
              @click="abrirFormulario('precio', l)"
            >
              Cambiar precio
            </button>
          </div>
        </li>
      </ul>

      <div class="totales">
        <div class="fila"><span>Neto</span><span>{{ formatoCLP(totales.neto) }}</span></div>
        <div class="fila"><span>IVA (19%) incluido</span><span>{{ formatoCLP(totales.iva) }}</span></div>
        <div class="fila total"><span>Total</span><span>{{ formatoCLP(totales.total) }}</span></div>
      </div>

      <p v-if="pendienteConfirmacion" class="error" role="alert">
        Hay una venta sin confirmar. Espera a que vuelva la conexión.
      </p>

      <div class="acciones">
        <button
          type="button"
          class="secundario"
          :disabled="!carro.length || procesando"
          @click="abrirFormulario('vaciar')"
        >
          Vaciar
        </button>
        <button type="button" class="grande" :disabled="!carro.length || pendienteConfirmacion" @click="abrirCobro">
          Cobrar {{ carro.length ? formatoCLP(totales.total) : '' }}
        </button>
      </div>
    </section>

    <PesoModal
      v-if="pesando"
      :nombre="pesando.nombre"
      :precio="lineaDeProducto(pesando.id)?.precio ?? pesando.precio"
      :en-carro="lineaDeProducto(pesando.id)?.cantidad ?? 0"
      @confirmar="confirmarPeso"
      @cerrar="cancelarPeso"
    />

    <PedirAutorizacionModal
      v-if="formulario && formularioConfig"
      v-bind="formularioConfig"
      @enviar="enviarSolicitud"
      @cerrar="formulario = null"
    />

    <SolicitudModal
      v-if="solicitud"
      :titulo="solicitud.titulo"
      :descripcion="solicitud.descripcion"
      @cancelar="cancelarSolicitud"
    />

    <CobroModal
      v-if="cobrando"
      :total="totales.total"
      :procesando="procesando"
      :error="errorCobro"
      @confirmar="confirmarCobro"
      @cerrar="cobrando = false"
    />
  </div>
</template>
