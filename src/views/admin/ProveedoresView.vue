<script setup>
import { computed, ref } from 'vue'
import { collection, doc, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuthStore } from '../../stores/auth'
import { useColeccion } from '../../composables/useColeccion'
import { registrarActividad } from '../../utils/actividad'

const auth = useAuthStore()
const { items, cargando, error } = useColeccion('proveedores')

const editandoId = ref(null) // null = formulario en modo "crear"
const nombre = ref('')
const telefono = ref('')
const email = ref('')
const mensaje = ref('')
const guardando = ref(false)

const ordenados = computed(() =>
  [...items.value].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
)

function limpiar() {
  editandoId.value = null
  nombre.value = ''
  telefono.value = ''
  email.value = ''
  mensaje.value = ''
}

function empezarEdicion(p) {
  editandoId.value = p.id
  nombre.value = p.nombre
  telefono.value = p.telefono ?? ''
  email.value = p.email ?? ''
  mensaje.value = ''
}

async function guardar() {
  mensaje.value = ''
  const nom = nombre.value.trim()
  if (!nom) {
    mensaje.value = 'El nombre es obligatorio.'
    return
  }
  const duplicado = items.value.some(
    (p) => p.id !== editandoId.value && p.nombre.trim().toLowerCase() === nom.toLowerCase(),
  )
  if (duplicado) {
    mensaje.value = 'Ya existe un proveedor con ese nombre.'
    return
  }

  const datos = {
    nombre: nom,
    telefono: telefono.value.trim() || null,
    email: email.value.trim() || null,
  }

  guardando.value = true
  try {
    const base = ['locales', auth.localId, 'proveedores']
    const lote = writeBatch(db)
    if (editandoId.value) {
      lote.update(doc(db, ...base, editandoId.value), datos)
      registrarActividad(lote, auth.perfil, {
        tipo: 'proveedor_editado',
        categoria: 'catalogo',
        mensaje: `Proveedor editado: ${nom}`,
        entidadId: editandoId.value,
      })
    } else {
      const ref = doc(collection(db, ...base))
      lote.set(ref, datos)
      registrarActividad(lote, auth.perfil, {
        tipo: 'proveedor_creado',
        categoria: 'catalogo',
        mensaje: `Proveedor creado: ${nom}`,
        entidadId: ref.id,
      })
    }
    await lote.commit()
    limpiar()
  } catch {
    mensaje.value = 'No se pudo guardar el proveedor.'
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <section>
    <h1>Proveedores</h1>

    <form class="tarjeta-form" @submit.prevent="guardar">
      <h2>{{ editandoId ? 'Editar proveedor' : 'Nuevo proveedor' }}</h2>
      <div class="rejilla">
        <div class="completo">
          <label for="pv-nombre">Nombre</label>
          <input id="pv-nombre" v-model="nombre" type="text" required />
        </div>
        <div>
          <label for="pv-telefono">Teléfono (opcional)</label>
          <input id="pv-telefono" v-model="telefono" type="text" />
        </div>
        <div>
          <label for="pv-email">Correo (opcional)</label>
          <input id="pv-email" v-model="email" type="email" />
        </div>
      </div>
      <p v-if="mensaje" class="error" role="alert">{{ mensaje }}</p>
      <div class="acciones">
        <button v-if="editandoId" type="button" class="secundario" @click="limpiar">Cancelar</button>
        <button type="submit" :disabled="guardando">
          {{ guardando ? 'Guardando…' : editandoId ? 'Guardar cambios' : 'Agregar proveedor' }}
        </button>
      </div>
    </form>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="cargando">Cargando…</p>

    <table v-else class="tabla">
      <thead>
        <tr><th>Nombre</th><th>Teléfono</th><th>Correo</th><th>Acciones</th></tr>
      </thead>
      <tbody>
        <tr v-for="p in ordenados" :key="p.id">
          <td>{{ p.nombre }}</td>
          <td>{{ p.telefono ?? '—' }}</td>
          <td>{{ p.email ?? '—' }}</td>
          <td class="acciones-fila">
            <button class="secundario chico" @click="empezarEdicion(p)">Editar</button>
          </td>
        </tr>
        <tr v-if="!ordenados.length">
          <td colspan="4" class="suave">Aún no hay proveedores.</td>
        </tr>
      </tbody>
    </table>
    <p class="suave">Por ahora los proveedores se crean y se editan, pero no se eliminan.</p>
  </section>
</template>
