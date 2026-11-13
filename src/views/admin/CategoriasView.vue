<script setup>
import { computed, ref } from 'vue'
import { collection, doc, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuthStore } from '../../stores/auth'
import { useColeccion } from '../../composables/useColeccion'
import { registrarActividad } from '../../utils/actividad'

const auth = useAuthStore()
const { items, cargando, error } = useColeccion('categorias')

const nuevo = ref('')
const editandoId = ref(null)
const editandoNombre = ref('')
const mensaje = ref('')

const ordenadas = computed(() =>
  [...items.value].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
)

// Evita duplicados que solo difieren en mayúsculas ("Abarrotes" y "abarrotes").
function existe(nombre, ignorarId = null) {
  const n = nombre.trim().toLowerCase()
  return items.value.some((c) => c.id !== ignorarId && c.nombre.trim().toLowerCase() === n)
}

async function crear() {
  mensaje.value = ''
  const nombre = nuevo.value.trim()
  if (!nombre) return
  if (existe(nombre)) {
    mensaje.value = 'Ya existe una categoría con ese nombre.'
    return
  }
  try {
    const lote = writeBatch(db)
    const ref = doc(collection(db, 'locales', auth.localId, 'categorias'))
    lote.set(ref, { nombre })
    registrarActividad(lote, auth.perfil, {
      tipo: 'categoria_creada',
      categoria: 'catalogo',
      mensaje: `Categoría creada: ${nombre}`,
      entidadId: ref.id,
    })
    await lote.commit()
    nuevo.value = ''
  } catch {
    mensaje.value = 'No se pudo crear la categoría.'
  }
}

function empezarEdicion(c) {
  editandoId.value = c.id
  editandoNombre.value = c.nombre
  mensaje.value = ''
}

async function guardarEdicion() {
  mensaje.value = ''
  const nombre = editandoNombre.value.trim()
  if (!nombre) {
    mensaje.value = 'El nombre no puede quedar vacío.'
    return
  }
  if (existe(nombre, editandoId.value)) {
    mensaje.value = 'Ya existe una categoría con ese nombre.'
    return
  }
  try {
    const anterior = items.value.find((c) => c.id === editandoId.value)?.nombre ?? ''
    if (anterior !== nombre) {
      const lote = writeBatch(db)
      lote.update(doc(db, 'locales', auth.localId, 'categorias', editandoId.value), { nombre })
      registrarActividad(lote, auth.perfil, {
        tipo: 'categoria_renombrada',
        categoria: 'catalogo',
        mensaje: `Categoría renombrada: ${anterior} → ${nombre}`,
        entidadId: editandoId.value,
      })
      await lote.commit()
    }
    editandoId.value = null
  } catch {
    mensaje.value = 'No se pudo guardar el cambio.'
  }
}
</script>

<template>
  <section>
    <h1>Categorías</h1>

    <form class="linea" @submit.prevent="crear">
      <input v-model="nuevo" type="text" placeholder="Nueva categoría" aria-label="Nueva categoría" />
      <button type="submit">Agregar</button>
    </form>

    <p v-if="mensaje" class="error" role="alert">{{ mensaje }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="cargando">Cargando…</p>

    <table v-else class="tabla">
      <thead>
        <tr><th>Nombre</th><th>Acciones</th></tr>
      </thead>
      <tbody>
        <tr v-for="c in ordenadas" :key="c.id">
          <td>
            <input
              v-if="editandoId === c.id"
              v-model="editandoNombre"
              type="text"
              aria-label="Nombre de la categoría"
              @keyup.enter="guardarEdicion"
            />
            <span v-else>{{ c.nombre }}</span>
          </td>
          <td class="acciones-fila">
            <template v-if="editandoId === c.id">
              <button class="chico" @click="guardarEdicion">Guardar</button>
              <button class="secundario chico" @click="editandoId = null">Cancelar</button>
            </template>
            <button v-else class="secundario chico" @click="empezarEdicion(c)">Renombrar</button>
          </td>
        </tr>
        <tr v-if="!ordenadas.length">
          <td colspan="2" class="suave">Aún no hay categorías.</td>
        </tr>
      </tbody>
    </table>
    <p class="suave">Por ahora las categorías se crean y se renombran, pero no se eliminan.</p>
  </section>
</template>
