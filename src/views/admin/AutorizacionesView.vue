<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuthStore } from '../../stores/auth'
import { VIGENCIA_MS, TIPOS_AUTORIZACION } from '../../utils/autorizaciones'
import { registrarActividad } from '../../utils/actividad'
import { msDe } from '../../utils/fechas'
import { haceCuanto } from '../../utils/tiempo'

const auth = useAuthStore()
const autorizaciones = ref([])
const cargando = ref(true)
const error = ref('')
const mensaje = ref('')
const ocupado = ref(null) // id de la solicitud que se está respondiendo
const ahora = ref(Date.now())
let reloj = null
let cancelar = null

onMounted(() => {
  reloj = setInterval(() => {
    ahora.value = Date.now()
  }, 30000)

  cancelar = onSnapshot(
    query(
      collection(db, 'locales', auth.localId, 'autorizaciones'),
      orderBy('createdAt', 'desc'),
      limit(60),
    ),
    (snap) => {
      autorizaciones.value = snap.docs.map((d) => {
        const x = d.data({ serverTimestamps: 'estimate' })
        return { id: d.id, ...x, ms: msDe(x.createdAt) }
      })
      cargando.value = false
    },
    () => {
      error.value = 'No se pudieron cargar las solicitudes.'
      cargando.value = false
    },
  )
})

onUnmounted(() => {
  clearInterval(reloj)
  cancelar?.()
})

const vigente = (a) => ahora.value - a.ms < VIGENCIA_MS
const pendientes = computed(() => autorizaciones.value.filter((a) => a.estado === 'pendiente' && vigente(a)))
const vencidas = computed(() => autorizaciones.value.filter((a) => a.estado === 'pendiente' && !vigente(a)))
const resueltas = computed(() => autorizaciones.value.filter((a) => a.estado !== 'pendiente'))

const ESTADOS = { aprobada: 'Aprobada', rechazada: 'Rechazada', cancelada: 'Cancelada' }

const etiqueta = (a) => TIPOS_AUTORIZACION[a.tipo] ?? 'Operación'

async function responder(a, aprobar) {
  mensaje.value = ''
  ocupado.value = a.id
  try {
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales', auth.localId, 'autorizaciones', a.id), {
      estado: aprobar ? 'aprobada' : 'rechazada',
      resueltoPor: auth.perfil.uid,
      resueltoPorNombre: auth.perfil.nombre ?? 'Administrador',
      resueltoEn: serverTimestamp(),
    })
    registrarActividad(lote, auth.perfil, {
      tipo: aprobar ? 'autorizacion_aprobada' : 'autorizacion_rechazada',
      categoria: 'autorizaciones',
      mensaje: `${aprobar ? 'Aprobada' : 'Rechazada'} (${a.cajaNombre ?? 'caja'}): ${a.detalle?.texto ?? etiqueta(a)}`,
      entidadId: a.id,
    })
    await lote.commit()
  } catch {
    mensaje.value = 'No se pudo registrar la respuesta. Puede que otra persona ya la haya resuelto o que la caja la haya cancelado.'
  } finally {
    ocupado.value = null
  }
}
</script>

<template>
  <section>
    <h1>Autorizaciones</h1>
    <p class="suave">
      Las cajas piden tu aprobación para quitar productos, dar descuentos, cambiar precios y anular
      ventas. Cada aprobación vale 10 minutos.
    </p>

    <p v-if="mensaje" class="error" role="alert">{{ mensaje }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="cargando">Cargando…</p>

    <template v-else>
      <h2>Pendientes</h2>
      <p v-if="!pendientes.length" class="suave">No hay solicitudes esperando respuesta.</p>
      <ul v-else class="solicitudes">
        <li v-for="a in pendientes" :key="a.id" class="solicitud">
          <div class="solicitud__cuerpo">
            <span class="etiqueta-categoria">{{ etiqueta(a) }}</span>
            <strong>{{ a.detalle?.texto }}</strong>
            <span v-if="a.motivo" class="suave">Motivo: {{ a.motivo }}</span>
            <small class="suave">
              {{ a.cajaNombre }} · {{ a.empleadoNombre }} · {{ haceCuanto(a.ms, ahora) }}
            </small>
          </div>
          <div class="solicitud__acciones">
            <button :disabled="ocupado === a.id" @click="responder(a, true)">Aprobar</button>
            <button class="secundario" :disabled="ocupado === a.id" @click="responder(a, false)">
              Rechazar
            </button>
          </div>
        </li>
      </ul>

      <template v-if="vencidas.length">
        <h2>Vencidas</h2>
        <p class="suave">Pasaron más de 10 minutos sin respuesta; la caja ya no las está esperando.</p>
        <ul class="solicitudes">
          <li v-for="a in vencidas" :key="a.id" class="solicitud vencida">
            <div class="solicitud__cuerpo">
              <span class="etiqueta-categoria">{{ etiqueta(a) }}</span>
              <span>{{ a.detalle?.texto }}</span>
              <small class="suave">{{ a.cajaNombre }} · {{ haceCuanto(a.ms, ahora) }}</small>
            </div>
            <div class="solicitud__acciones">
              <button class="secundario chico" :disabled="ocupado === a.id" @click="responder(a, false)">
                Descartar
              </button>
            </div>
          </li>
        </ul>
      </template>

      <h2>Historial</h2>
      <p v-if="!resueltas.length" class="suave">Aún no hay solicitudes resueltas.</p>
      <div v-else class="desplazable">
        <table class="tabla">
          <thead>
            <tr><th>Estado</th><th>Qué</th><th>Caja</th><th>Pedida</th><th>Respondió</th></tr>
          </thead>
          <tbody>
            <tr v-for="a in resueltas" :key="a.id">
              <td>
                <span class="insignia" :class="a.estado === 'aprobada' ? 'ok' : 'off'">
                  {{ ESTADOS[a.estado] ?? a.estado }}
                </span>
              </td>
              <td>
                {{ a.detalle?.texto ?? etiqueta(a) }}
                <small v-if="a.motivo" class="suave"><br />Motivo: {{ a.motivo }}</small>
              </td>
              <td>{{ a.cajaNombre }}<br /><small class="suave">{{ a.empleadoNombre }}</small></td>
              <td>{{ haceCuanto(a.ms, ahora) }}</td>
              <td>{{ a.resueltoPorNombre ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
