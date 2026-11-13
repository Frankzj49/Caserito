<script setup>
import { computed, ref } from 'vue'
import { doc, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuthStore } from '../../stores/auth'
import { useColeccion } from '../../composables/useColeccion'
import { registrarActividad } from '../../utils/actividad'
import EmpleadoModal from '../../components/EmpleadoModal.vue'

const auth = useAuthStore()
const { items: empleados, cargando, error } = useColeccion('empleados')

const mensaje = ref('')
// { modo: 'crear' | 'pin' | 'activar', empleado: objeto | null }
const modal = ref(null)

const ordenados = computed(() =>
  [...empleados.value].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
)

async function desactivar(e) {
  mensaje.value = ''
  if (!window.confirm(`¿Desactivar a ${e.nombre}? Ya no podrá identificarse en la caja.`)) return
  try {
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales', auth.localId, 'empleados', e.id), { activo: false })
    registrarActividad(lote, auth.perfil, {
      tipo: 'empleado_desactivado',
      categoria: 'personal',
      mensaje: `Empleado desactivado: ${e.nombre}`,
      entidadId: e.id,
    })
    await lote.commit()
  } catch {
    mensaje.value = 'No se pudo desactivar al empleado.'
  }
}
</script>

<template>
  <section>
    <div class="encabezado">
      <h1>Empleados</h1>
      <button @click="modal = { modo: 'crear', empleado: null }">Nuevo empleado</button>
    </div>

    <p class="suave">
      Cada empleado se identifica en la caja con un PIN de 4 dígitos, único en el local. El PIN no
      se puede volver a ver: si se olvida, se cambia por uno nuevo.
    </p>

    <p v-if="mensaje" class="error" role="alert">{{ mensaje }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="cargando">Cargando…</p>

    <div v-else class="desplazable">
      <table class="tabla">
        <thead>
          <tr><th>Empleado</th><th>Estado</th><th>Acciones</th></tr>
        </thead>
        <tbody>
          <tr v-for="e in ordenados" :key="e.id" :class="{ inactivo: e.activo === false }">
            <td>{{ e.nombre }}</td>
            <td>
              <span class="insignia" :class="e.activo === false ? 'off' : 'ok'">
                {{ e.activo === false ? 'Desactivado' : 'Activo' }}
              </span>
            </td>
            <td class="acciones-fila">
              <template v-if="e.activo === false">
                <button class="secundario chico" @click="modal = { modo: 'activar', empleado: e }">
                  Activar
                </button>
              </template>
              <template v-else>
                <button class="secundario chico" @click="modal = { modo: 'pin', empleado: e }">
                  Cambiar PIN
                </button>
                <button class="secundario chico" @click="desactivar(e)">Desactivar</button>
              </template>
            </td>
          </tr>
          <tr v-if="!ordenados.length">
            <td colspan="3" class="suave">Aún no hay empleados.</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="suave">Los empleados no se eliminan: al desactivarlos se conserva el historial.</p>

    <EmpleadoModal
      v-if="modal"
      :modo="modal.modo"
      :empleado="modal.empleado"
      :empleados="empleados"
      @cerrar="modal = null"
    />
  </section>
</template>
