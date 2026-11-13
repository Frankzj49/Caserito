<script setup>
import { computed, ref } from 'vue'
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from '../stores/auth'
import { registrarActividad } from '../utils/actividad'
import { empleadoConPin, generarSal, hashPin, pinValido } from '../utils/pin'

const props = defineProps({
  modo: { type: String, required: true }, // 'crear' | 'pin' | 'activar'
  empleado: { type: Object, default: null },
  empleados: { type: Array, required: true },
})
const emit = defineEmits(['cerrar'])

const auth = useAuthStore()
const nombre = ref('')
const pin = ref('')
const pin2 = ref('')
const error = ref('')
const guardando = ref(false)

const titulo = computed(() => {
  if (props.modo === 'crear') return 'Nuevo empleado'
  if (props.modo === 'pin') return `Cambiar el PIN de ${props.empleado.nombre}`
  return `Activar a ${props.empleado.nombre}`
})

async function guardar() {
  error.value = ''
  const nom = nombre.value.trim()

  if (props.modo === 'crear') {
    if (!nom) {
      error.value = 'El nombre es obligatorio.'
      return
    }
    if (props.empleados.some((e) => e.nombre.trim().toLowerCase() === nom.toLowerCase())) {
      error.value = 'Ya existe un empleado con ese nombre.'
      return
    }
  }
  if (!pinValido(pin.value)) {
    error.value = 'El PIN debe tener exactamente 4 dígitos.'
    return
  }
  if (pin.value !== pin2.value) {
    error.value = 'Los PIN no coinciden.'
    return
  }

  guardando.value = true
  try {
    // Cada PIN debe ser único entre los empleados activos del local.
    const activos = props.empleados.filter((e) => e.activo !== false)
    const enUso = await empleadoConPin(pin.value, activos, props.empleado?.id ?? null)
    if (enUso) {
      error.value = 'Ese PIN ya lo usa otro empleado. Elige uno distinto.'
      return
    }

    const sal = generarSal()
    const hash = await hashPin(pin.value, sal)
    const base = ['locales', auth.localId, 'empleados']
    const lote = writeBatch(db)

    if (props.modo === 'crear') {
      const ref = doc(collection(db, ...base))
      lote.set(ref, { nombre: nom, pinHash: hash, pinSalt: sal, activo: true, creado: serverTimestamp() })
      registrarActividad(lote, auth.perfil, {
        tipo: 'empleado_creado',
        categoria: 'personal',
        mensaje: `Empleado creado: ${nom}`,
        entidadId: ref.id,
      })
    } else if (props.modo === 'pin') {
      lote.update(doc(db, ...base, props.empleado.id), { pinHash: hash, pinSalt: sal })
      registrarActividad(lote, auth.perfil, {
        tipo: 'pin_cambiado',
        categoria: 'personal',
        mensaje: `PIN cambiado: ${props.empleado.nombre}`,
        entidadId: props.empleado.id,
      })
    } else {
      lote.update(doc(db, ...base, props.empleado.id), { pinHash: hash, pinSalt: sal, activo: true })
      registrarActividad(lote, auth.perfil, {
        tipo: 'empleado_activado',
        categoria: 'personal',
        mensaje: `Empleado activado: ${props.empleado.nombre}`,
        entidadId: props.empleado.id,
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
    <form class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-empleado" @submit.prevent="guardar">
      <h2 id="titulo-empleado">{{ titulo }}</h2>

      <div v-if="modo === 'crear'">
        <label for="e-nombre">Nombre</label>
        <input id="e-nombre" v-model="nombre" type="text" required />
      </div>

      <div class="rejilla">
        <div>
          <label for="e-pin">PIN (4 dígitos)</label>
          <input
            id="e-pin"
            v-model="pin"
            type="password"
            inputmode="numeric"
            maxlength="4"
            autocomplete="off"
            required
            @input="pin = pin.replace(/\D/g, '')"
          />
        </div>
        <div>
          <label for="e-pin2">Repite el PIN</label>
          <input
            id="e-pin2"
            v-model="pin2"
            type="password"
            inputmode="numeric"
            maxlength="4"
            autocomplete="off"
            required
            @input="pin2 = pin2.replace(/\D/g, '')"
          />
        </div>
      </div>

      <p v-if="modo === 'activar'" class="suave">
        Al reactivar a un empleado se define un PIN nuevo.
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </div>
</template>
