<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useAuthStore } from '../stores/auth'
import { formatoCLP } from '../utils/formato'
import { registrarVenta } from '../utils/registrarVenta'
import {
  MAX_LINEAS,
  agregarAlCarro,
  cambiarCantidad,
  quitarDelCarro,
  totalesDeCarro,
} from '../utils/venta'
import CobroModal from './CobroModal.vue'

const props = defineProps({
  caja: { type: Object, required: true },
  turno: { type: Object, required: true },
  empleado: { type: Object, required: true },
  productos: { type: Array, required: true },
  enLinea: { type: Boolean, default: true },
})
const emit = defineEmits(['vendido', 'carro'])

const auth = useAuthStore()

const entrada = ref(null)
const buscar = ref('')
const aviso = ref('')
const carro = ref([])
const cambios = ref([]) // cambios manuales de cantidad
const quitados = ref([]) // productos quitados antes de cobrar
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
  const t = buscar.value.trim().toLowerCase()
  if (!t) return []
  return activos.value
    .filter((p) => p.nombre.toLowerCase().includes(t) || (p.codigos ?? []).some((c) => c.toLowerCase().includes(t)))
    .sort(porNombre)
    .slice(0, 12)
})

// Accesos rápidos: los productos sin código de barras (pan, fruta...) no se pueden escanear.
const rapidos = computed(() =>
  activos.value.filter((p) => (p.codigos ?? []).some(esInterno)).sort(porNombre).slice(0, 12),
)

const enfocar = () => nextTick(() => entrada.value?.focus())
onMounted(enfocar)

// La vista de caja necesita saber si hay una venta en curso (no se puede cambiar de
// empleado ni cerrar el turno a mitad de una venta).
watch(() => carro.value.length, (n) => emit('carro', n), { immediate: true })
onUnmounted(() => emit('carro', 0))

function agregar(p) {
  aviso.value = ''
  const yaEsta = carro.value.some((l) => l.productoId === p.id)
  if (!yaEsta && carro.value.length >= MAX_LINEAS) {
    aviso.value = `El carro admite hasta ${MAX_LINEAS} productos distintos. Cobra esta venta y sigue con otra.`
    return
  }
  agregarAlCarro(carro.value, p, 1)
  buscar.value = ''
  if ((p.stock ?? 0) <= 0) {
    aviso.value = `«${p.nombre}» no tiene stock registrado: se venderá igual y quedará por regularizar.`
  }
  enfocar()
}

// Enter: con un lector de códigos, el código llega seguido de Enter.
function alEnter() {
  const t = buscar.value.trim().toLowerCase()
  if (!t) return
  const exacto = activos.value.find((p) => (p.codigos ?? []).some((c) => c.toLowerCase() === t))
  const elegido = exacto ?? (resultados.value.length === 1 ? resultados.value[0] : null)
  if (elegido) agregar(elegido)
  else aviso.value = resultados.value.length ? 'Elige un producto de la lista.' : 'No se encontró ningún producto.'
}

function cantidadManual(linea, evento) {
  const n = Number(evento.target.value)
  if (!cambiarCantidad(carro.value, linea.productoId, n, cambios.value)) {
    evento.target.value = linea.cantidad // valor inválido o sin cambios: se restaura
  }
}

function sumar(linea, delta) {
  cambiarCantidad(carro.value, linea.productoId, linea.cantidad + delta, cambios.value)
}

// Aquí la autorización del administrador se conectará en la etapa de autorizaciones.
function quitar(linea) {
  quitarDelCarro(carro.value, linea.productoId, quitados.value)
  enfocar()
}

function vaciar() {
  for (const l of [...carro.value]) quitarDelCarro(carro.value, l.productoId, quitados.value)
  aviso.value = ''
  enfocar()
}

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
        @keydown.enter.prevent="alEnter"
      />
      <p v-if="aviso" class="aviso-caja" role="status">{{ aviso }}</p>

      <ul v-if="resultados.length" class="resultados">
        <li v-for="p in resultados" :key="p.id">
          <button type="button" class="resultado" @click="agregar(p)">
            <span>{{ p.nombre }}</span>
            <span class="precio">{{ formatoCLP(p.precio) }}</span>
          </button>
        </li>
      </ul>

      <template v-else-if="!buscar && rapidos.length">
        <h3 class="subtitulo">Sin código de barras</h3>
        <div class="rapidos">
          <button v-for="p in rapidos" :key="p.id" type="button" class="secundario" @click="agregar(p)">
            {{ p.nombre }}<br /><small>{{ formatoCLP(p.precio) }}</small>
          </button>
        </div>
      </template>
    </section>

    <section class="pos__carro">
      <h2>Venta en curso</h2>

      <p v-if="!carro.length" class="suave">Escanea o busca un producto para empezar.</p>

      <ul v-else class="lineas">
        <li v-for="l in carro" :key="l.productoId" class="linea">
          <div class="linea__nombre">
            <strong>{{ l.nombre }}</strong>
            <small class="suave">{{ formatoCLP(l.precio) }} c/u</small>
          </div>
          <div class="linea__cantidad">
            <button type="button" class="secundario chico" aria-label="Menos" @click="sumar(l, -1)">−</button>
            <input
              :value="l.cantidad"
              type="number"
              min="1"
              step="1"
              aria-label="Cantidad"
              @change="cantidadManual(l, $event)"
            />
            <button type="button" class="secundario chico" aria-label="Más" @click="sumar(l, 1)">+</button>
          </div>
          <div class="linea__subtotal">{{ formatoCLP(l.precio * l.cantidad) }}</div>
          <button type="button" class="secundario chico" aria-label="Quitar" @click="quitar(l)">✕</button>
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
        <button type="button" class="secundario" :disabled="!carro.length || procesando" @click="vaciar">
          Vaciar
        </button>
        <button type="button" class="grande" :disabled="!carro.length || pendienteConfirmacion" @click="abrirCobro">
          Cobrar {{ carro.length ? formatoCLP(totales.total) : '' }}
        </button>
      </div>
    </section>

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
