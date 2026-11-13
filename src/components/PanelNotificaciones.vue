<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useNotificacionesStore } from '../stores/notificaciones'
import { CATEGORIAS, RUTA_POR_TIPO, nivelDe } from '../utils/actividad'
import { haceCuanto } from '../utils/tiempo'

const store = useNotificacionesStore()

const tab = ref('actividad') // 'actividad' | 'pendientes'
const filtro = ref('todas') // 'todas' o una categoría

// Reloj para actualizar los "hace X min" sin recargar.
const ahora = ref(Date.now())
let reloj = null

function alPulsarTecla(e) {
  if (e.key === 'Escape' && store.abierto) store.cerrar()
}

onMounted(() => {
  store.iniciar()
  reloj = setInterval(() => {
    ahora.value = Date.now()
  }, 30000)
  window.addEventListener('keydown', alPulsarTecla)
})

onUnmounted(() => {
  store.detener()
  clearInterval(reloj)
  window.removeEventListener('keydown', alPulsarTecla)
})

const listaDeLaPestana = computed(() =>
  tab.value === 'actividad' ? store.eventos : store.pendientes,
)

// Categorías que tienen elementos en la pestaña actual, con su cantidad.
const categoriasDisponibles = computed(() => {
  const cuenta = {}
  for (const n of listaDeLaPestana.value) cuenta[n.categoria] = (cuenta[n.categoria] ?? 0) + 1
  return Object.keys(CATEGORIAS)
    .filter((c) => cuenta[c])
    .map((c) => ({ id: c, ...CATEGORIAS[c], cantidad: cuenta[c] }))
})

const visibles = computed(() =>
  filtro.value === 'todas'
    ? listaDeLaPestana.value
    : listaDeLaPestana.value.filter((n) => n.categoria === filtro.value),
)

// Si el filtro elegido ya no tiene elementos (o se cambia de pestaña), volver a "todas".
watch([tab, categoriasDisponibles], () => {
  if (filtro.value !== 'todas' && !categoriasDisponibles.value.some((c) => c.id === filtro.value)) {
    filtro.value = 'todas'
  }
})

const rutaDe = (n) => RUTA_POR_TIPO[n.tipo] ?? null

function alternar() {
  if (store.abierto) store.cerrar()
  else store.abrir()
}
</script>

<template>
  <div class="notificaciones">
    <button
      class="campana"
      type="button"
      aria-label="Notificaciones"
      :aria-expanded="store.abierto"
      @click="alternar"
    >
      🔔
      <span v-if="store.contador" class="contador">
        {{ store.contador > 99 ? '99+' : store.contador }}
      </span>
    </button>

    <div v-if="store.abierto" class="velo" @click="store.cerrar()"></div>

    <aside v-if="store.abierto" class="panel-notif" role="dialog" aria-label="Notificaciones">
      <header class="panel-notif__cabecera">
        <h2>Notificaciones</h2>
        <button class="secundario chico" type="button" @click="store.cerrar()">Cerrar</button>
      </header>

      <div class="pestanas" role="tablist">
        <button
          type="button"
          role="tab"
          :aria-selected="tab === 'actividad'"
          :class="{ activa: tab === 'actividad' }"
          @click="tab = 'actividad'"
        >
          Actividad
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="tab === 'pendientes'"
          :class="{ activa: tab === 'pendientes' }"
          @click="tab = 'pendientes'"
        >
          Pendientes
          <span v-if="store.pendientes.length" class="cuenta">{{ store.pendientes.length }}</span>
        </button>
      </div>

      <div v-if="categoriasDisponibles.length" class="filtros">
        <button
          type="button"
          class="filtro"
          :class="{ activo: filtro === 'todas' }"
          @click="filtro = 'todas'"
        >
          Todas
        </button>
        <button
          v-for="c in categoriasDisponibles"
          :key="c.id"
          type="button"
          class="filtro"
          :class="{ activo: filtro === c.id }"
          @click="filtro = c.id"
        >
          {{ c.icono }} {{ c.etiqueta }} ({{ c.cantidad }})
        </button>
      </div>

      <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>

      <ul class="lista-notif">
        <li v-for="n in visibles" :key="n.id">
          <component
            :is="rutaDe(n) ? RouterLink : 'div'"
            :to="rutaDe(n) ? { name: rutaDe(n) } : undefined"
            class="item-notif"
            :class="[nivelDe(n.tipo), { nuevo: store.esNuevo(n) }]"
            @click="rutaDe(n) && store.cerrar()"
          >
            <span class="icono" aria-hidden="true">{{ CATEGORIAS[n.categoria]?.icono }}</span>
            <span class="cuerpo">
              <span class="etiqueta-categoria">{{ CATEGORIAS[n.categoria]?.etiqueta }}</span>
              <span class="mensaje">{{ n.mensaje }}</span>
              <span class="meta">
                <template v-if="n.ms">{{ haceCuanto(n.ms, ahora) }}</template>
                <template v-if="n.autor"> · {{ n.autor }}</template>
                <template v-if="n.empleadoNombre"> · {{ n.empleadoNombre }}</template>
              </span>
            </span>
          </component>
        </li>
      </ul>

      <p v-if="!visibles.length" class="suave vacio">
        {{ tab === 'actividad' ? 'Aún no hay actividad.' : 'No hay nada pendiente.' }}
      </p>
      <p v-if="tab === 'actividad'" class="suave pie">
        Se muestran las últimas 50 acciones; las de más de 30 días se eliminan solas.
      </p>
    </aside>
  </div>
</template>
