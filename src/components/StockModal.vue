<script setup>
import { computed, ref } from 'vue'
import { collection, doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from '../stores/auth'
import { registrarActividad } from '../utils/actividad'
import { leerCantidadDeStock, textoCantidad, textoConUnidad } from '../utils/cantidad'
import CampoCantidad from './CampoCantidad.vue'

const props = defineProps({
  producto: { type: Object, required: true },
})
const emit = defineEmits(['cerrar'])

const auth = useAuthStore()
const modo = ref('conteo') // 'conteo' = fijar la cantidad real contada; 'ingreso' = sumar mercadería
const cantidad = ref('')
const motivo = ref('')
const error = ref('')
const guardando = ref(false)

const stockActual = computed(() => props.producto.stock)
const porPeso = computed(() => props.producto.porPeso === true)
const texto = (n) => textoCantidad(n, porPeso.value)

async function guardar() {
  error.value = ''
  const n = leerCantidadDeStock(cantidad.value, porPeso.value) // null = no válida
  const formato = porPeso.value ? 'un peso en kilos (hasta 3 decimales)' : 'un número entero'

  let delta
  if (modo.value === 'ingreso') {
    if (!n) {
      error.value = `El ingreso debe ser ${formato} mayor que 0.`
      return
    }
    delta = n
  } else {
    if (n === null) {
      error.value = `La cantidad contada debe ser ${formato}, 0 o mayor.`
      return
    }
    delta = n - stockActual.value
    if (delta === 0) {
      error.value = 'La cantidad contada coincide con el stock registrado: no hay nada que ajustar.'
      return
    }
  }

  guardando.value = true
  try {
    const base = ['locales', auth.localId]
    const lote = writeBatch(db)
    lote.update(doc(db, ...base, 'productos', props.producto.id), { stock: increment(delta) })
    lote.set(doc(collection(db, ...base, 'movimientos')), {
      tipo: modo.value, // 'conteo' o 'ingreso'
      productoId: props.producto.id,
      delta,
      stockAnterior: stockActual.value,
      stockResultante: stockActual.value + delta,
      motivo: motivo.value.trim(),
      uid: auth.perfil.uid,
      createdAt: serverTimestamp(),
    })
    const p = props.producto
    const anterior = stockActual.value
    const nuevo = anterior + delta
    const mensaje =
      modo.value === 'ingreso'
        ? `Ingreso de ${textoConUnidad(delta, porPeso.value)}: ${p.nombre}`
        : anterior < 0
          ? `Conteo de ${p.nombre}: regularizado (quedan ${texto(nuevo)})`
          : `Conteo de ${p.nombre}: ${texto(anterior)} → ${texto(nuevo)}`
    registrarActividad(lote, auth.perfil, {
      tipo: modo.value === 'ingreso' ? 'stock_ingreso' : 'stock_conteo',
      categoria: 'inventario',
      mensaje,
      entidadId: p.id,
    })
    if (nuevo <= p.stockMinimo && anterior > p.stockMinimo) {
      registrarActividad(lote, auth.perfil, {
        tipo: 'stock_bajo',
        categoria: 'inventario',
        mensaje: `Stock bajo: ${p.nombre} (quedan ${texto(nuevo)}, mínimo ${texto(p.stockMinimo)})`,
        entidadId: p.id,
      })
    }
    await lote.commit()
    emit('cerrar')
  } catch {
    error.value = 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.'
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <div class="fondo-modal" @click.self="emit('cerrar')">
    <form
      class="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-stock"
      @submit.prevent="guardar"
    >
      <h2 id="titulo-stock">Stock de {{ producto.nombre }}</h2>

      <p>
        Stock registrado:
        <template v-if="stockActual < 0">
          <strong class="alerta">Sin stock</strong>
          <span class="alerta"> ({{ texto(-stockActual) }} {{ porPeso ? 'vendidos' : 'vendidas' }} sin registro)</span>
        </template>
        <strong v-else>{{ texto(stockActual) }}</strong>
      </p>

      <fieldset class="opciones">
        <legend>¿Qué quieres registrar?</legend>
        <label class="opcion">
          <input v-model="modo" type="radio" value="conteo" />
          Conteo físico (la cantidad real que hay en el local)
        </label>
        <label class="opcion">
          <input v-model="modo" type="radio" value="ingreso" />
          Ingreso de mercadería ({{ porPeso ? 'kilos' : 'unidades' }} que llegan)
        </label>
      </fieldset>

      <label for="s-cantidad">
        {{ modo === 'conteo' ? 'Cantidad contada' : porPeso ? 'Peso que ingresa' : 'Unidades que ingresan' }}
        <template v-if="porPeso"> (kilos)</template>
      </label>
      <CampoCantidad id="s-cantidad" v-model="cantidad" :por-peso="porPeso" required />

      <label for="s-motivo">Motivo (opcional)</label>
      <input id="s-motivo" v-model="motivo" type="text" />

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </div>
</template>
