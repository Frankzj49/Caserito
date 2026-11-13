<script setup>
import { computed, ref } from 'vue'
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../../firebase'
import { crearCuentaDeCaja } from '../../firebase/cuentas'
import { useAuthStore } from '../../stores/auth'
import { useColeccion } from '../../composables/useColeccion'
import { registrarActividad } from '../../utils/actividad'
import { correoDeCaja, generarClave } from '../../utils/accesos'
import CredencialesModal from '../../components/CredencialesModal.vue'

const auth = useAuthStore()
const { items: cajas, cargando, error } = useColeccion('cajas')

const nombreNueva = ref('')
const mensaje = ref('')
const ocupado = ref(false)
const credenciales = ref(null) // { titulo, email, clave }

const ordenadas = computed(() =>
  [...cajas.value].sort((a, b) =>
    (a.prefijo ?? '').localeCompare(b.prefijo ?? '', 'es', { numeric: true }),
  ),
)

function textoError(e) {
  switch (e?.code) {
    case 'auth/network-request-failed':
      return 'No hay conexión con el servidor.'
    case 'auth/operation-not-allowed':
      return 'El acceso con correo y contraseña no está habilitado en Firebase.'
    case 'permission-denied':
      return 'No tienes permiso para hacer esto.'
    default:
      return 'No se pudo completar la operación. Inténtalo de nuevo.'
  }
}

// Prefijo del número de venta de la caja: C1, C2, C3... (no se repite en el local).
function siguientePrefijo() {
  const usados = new Set(cajas.value.map((c) => c.prefijo))
  let n = 1
  while (usados.has(`C${n}`)) n++
  return `C${n}`
}

async function hayTurnoAbierto(cajaId) {
  const snap = await getDocs(
    query(
      collection(db, 'locales', auth.localId, 'turnos'),
      where('cajaId', '==', cajaId),
      where('estado', '==', 'abierto'),
      limit(1),
    ),
  )
  return !snap.empty
}

async function crear() {
  mensaje.value = ''
  const nombre = nombreNueva.value.trim()
  if (!nombre) {
    mensaje.value = 'Escribe un nombre para la caja.'
    return
  }
  if (cajas.value.some((c) => c.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
    mensaje.value = 'Ya existe una caja con ese nombre.'
    return
  }

  ocupado.value = true
  try {
    const prefijo = siguientePrefijo()
    const email = correoDeCaja(auth.localId, prefijo)
    const clave = generarClave()
    const uid = await crearCuentaDeCaja(email, clave)

    const refCaja = doc(collection(db, 'locales', auth.localId, 'cajas'))
    const lote = writeBatch(db)
    lote.set(refCaja, {
      nombre,
      prefijo,
      uid,
      emailAcceso: email,
      activa: true,
      secuenciaVenta: 0,
      creado: serverTimestamp(),
    })
    lote.set(doc(db, 'usuarios', uid), {
      localId: auth.localId,
      rol: 'caja',
      cajaId: refCaja.id,
      nombre,
      activo: true,
    })
    registrarActividad(lote, auth.perfil, {
      tipo: 'caja_creada',
      categoria: 'personal',
      mensaje: `Caja creada: ${nombre} (${prefijo})`,
      entidadId: refCaja.id,
    })
    await lote.commit()

    credenciales.value = { titulo: `Acceso de ${nombre}`, email, clave }
    nombreNueva.value = ''
  } catch (e) {
    mensaje.value = textoError(e)
  } finally {
    ocupado.value = false
  }
}

async function cambiarEstado(c, activar) {
  mensaje.value = ''
  try {
    if (!activar) {
      if (await hayTurnoAbierto(c.id)) {
        mensaje.value = `«${c.nombre}» tiene un turno abierto. Pide que lo cierren antes de desactivarla.`
        return
      }
      const ok = window.confirm(
        `¿Desactivar «${c.nombre}»? Dejará de poder iniciar sesión. Sus ventas y su numeración se conservan.`,
      )
      if (!ok) return
    }
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales', auth.localId, 'cajas', c.id), { activa: activar })
    if (c.uid) lote.update(doc(db, 'usuarios', c.uid), { activo: activar })
    registrarActividad(lote, auth.perfil, {
      tipo: activar ? 'caja_activada' : 'caja_desactivada',
      categoria: 'personal',
      mensaje: `${activar ? 'Caja activada' : 'Caja desactivada'}: ${c.nombre} (${c.prefijo})`,
      entidadId: c.id,
    })
    await lote.commit()
  } catch (e) {
    mensaje.value = textoError(e)
  }
}

// La caja sigue siendo la misma (mismo id, prefijo y contador de ventas): solo cambia
// la cuenta con la que se inicia sesión. La cuenta anterior queda desactivada.
async function restablecerAcceso(c) {
  mensaje.value = ''
  const ok = window.confirm(
    `¿Restablecer el acceso de «${c.nombre}»? Se crea una contraseña nueva y la anterior deja de funcionar. Las ventas y la numeración continúan igual.`,
  )
  if (!ok) return

  ocupado.value = true
  try {
    const email = correoDeCaja(auth.localId, c.prefijo)
    const clave = generarClave()
    const uidNuevo = await crearCuentaDeCaja(email, clave)

    const lote = writeBatch(db)
    lote.set(doc(db, 'usuarios', uidNuevo), {
      localId: auth.localId,
      rol: 'caja',
      cajaId: c.id,
      nombre: c.nombre,
      activo: c.activa !== false,
    })
    if (c.uid) lote.update(doc(db, 'usuarios', c.uid), { activo: false })
    lote.update(doc(db, 'locales', auth.localId, 'cajas', c.id), { uid: uidNuevo, emailAcceso: email })
    registrarActividad(lote, auth.perfil, {
      tipo: 'caja_acceso_restablecido',
      categoria: 'personal',
      mensaje: `Acceso restablecido: ${c.nombre} (${c.prefijo})`,
      entidadId: c.id,
    })
    await lote.commit()

    credenciales.value = { titulo: `Nuevo acceso de ${c.nombre}`, email, clave }
  } catch (e) {
    mensaje.value = textoError(e)
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section>
    <h1>Cajas</h1>

    <form class="tarjeta-form" @submit.prevent="crear">
      <h2>Nueva caja</h2>
      <label for="c-nombre">Nombre</label>
      <input id="c-nombre" v-model="nombreNueva" type="text" placeholder="Ej: Caja principal" required />
      <p class="suave">
        Al crearla se genera su acceso (correo y contraseña) para iniciar sesión en ese computador.
      </p>
      <div class="acciones">
        <button type="submit" :disabled="ocupado">{{ ocupado ? 'Procesando…' : 'Crear caja' }}</button>
      </div>
    </form>

    <p v-if="mensaje" class="error" role="alert">{{ mensaje }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="cargando">Cargando…</p>

    <div v-else class="desplazable">
      <table class="tabla">
        <thead>
          <tr>
            <th>Caja</th>
            <th>Prefijo</th>
            <th>Estado</th>
            <th>Ventas registradas</th>
            <th>Correo de acceso</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in ordenadas" :key="c.id" :class="{ inactivo: c.activa === false }">
            <td>{{ c.nombre }}</td>
            <td>{{ c.prefijo }}</td>
            <td>
              <span class="insignia" :class="c.activa === false ? 'off' : 'ok'">
                {{ c.activa === false ? 'Desactivada' : 'Activa' }}
              </span>
            </td>
            <td>{{ c.secuenciaVenta ?? 0 }}</td>
            <td>{{ c.emailAcceso ?? '—' }}</td>
            <td class="acciones-fila">
              <button class="secundario chico" :disabled="ocupado" @click="restablecerAcceso(c)">
                Restablecer acceso
              </button>
              <button
                class="secundario chico"
                :disabled="ocupado"
                @click="cambiarEstado(c, c.activa === false)"
              >
                {{ c.activa === false ? 'Activar' : 'Desactivar' }}
              </button>
            </td>
          </tr>
          <tr v-if="!ordenadas.length">
            <td colspan="6" class="suave">Aún no hay cajas.</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="suave">
      Las cajas no se eliminan: al desactivarlas se conservan sus ventas y su numeración.
    </p>

    <CredencialesModal
      v-if="credenciales"
      :titulo="credenciales.titulo"
      :email="credenciales.email"
      :clave="credenciales.clave"
      @cerrar="credenciales = null"
    />
  </section>
</template>
