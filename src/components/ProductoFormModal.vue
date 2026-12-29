<script setup>
import { computed, ref } from 'vue'
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuthStore } from '../stores/auth'
import { formatoCLP } from '../utils/formato'
import { gramosAKilos, leerCantidadDeStock, textoCantidad } from '../utils/cantidad'
import CampoCantidad from './CampoCantidad.vue'
import InputMonto from './InputMonto.vue'
import { registrarActividad } from '../utils/actividad'

const props = defineProps({
  producto: { type: Object, default: null }, // null = crear
  productos: { type: Array, required: true },
  categorias: { type: Array, required: true },
  proveedores: { type: Array, required: true },
})
const emit = defineEmits(['cerrar'])

const auth = useAuthStore()
const esEdicion = computed(() => props.producto !== null)

const nombre = ref(props.producto?.nombre ?? '')
const codigosTexto = ref((props.producto?.codigos ?? []).join(', '))
const precio = ref(props.producto?.precio ?? '')
// Se elige solo al crear: cambiarlo después mezclaría unidades con gramos en el stock y las ventas.
const porPeso = ref(props.producto?.porPeso === true)
const stockInicial = ref(0)
const stockMinimo = ref(
  porPeso.value ? gramosAKilos(props.producto.stockMinimo) : (props.producto?.stockMinimo ?? 5),
)
const categoriaId = ref(props.producto?.categoriaId ?? '')
const proveedorId = ref(props.producto?.proveedorId ?? '')
const error = ref('')
const guardando = ref(false)

const entero = (valor) => (valor === '' || valor === null ? NaN : Number(valor))

// Código interno para productos sin código de barras: INT-000001, INT-000002...
function siguienteCodigoInterno() {
  let max = 0
  for (const p of props.productos) {
    for (const c of p.codigos ?? []) {
      const m = /^INT-(\d+)$/.exec(c)
      if (m) max = Math.max(max, Number(m[1]))
    }
  }
  return `INT-${String(max + 1).padStart(6, '0')}`
}

async function guardar() {
  error.value = ''

  const nom = nombre.value.trim()
  const pre = entero(precio.value)
  const min = leerCantidadDeStock(stockMinimo.value, porPeso.value) // null = no válida
  const ini = leerCantidadDeStock(stockInicial.value, porPeso.value)
  const formato = porPeso.value ? 'un peso en kilos (hasta 3 decimales)' : 'un número entero'
  let codigos = [
    ...new Set(
      codigosTexto.value
        .split(/[\s,;]+/)
        .map((c) => c.trim())
        .filter(Boolean),
    ),
  ]

  if (!nom) {
    error.value = 'El nombre es obligatorio.'
    return
  }
  if (!Number.isInteger(pre) || pre <= 0) {
    error.value = 'El precio debe ser un número entero mayor que 0.'
    return
  }
  if (min === null) {
    error.value = `El stock mínimo debe ser ${formato}, 0 o mayor.`
    return
  }
  if (!esEdicion.value && ini === null) {
    error.value = `El stock inicial debe ser ${formato}, 0 o mayor.`
    return
  }

  // Un código no puede repetirse en otro producto del local.
  for (const c of codigos) {
    const otro = props.productos.find(
      (p) => p.id !== props.producto?.id && (p.codigos ?? []).includes(c),
    )
    if (otro) {
      error.value = `El código ${c} ya pertenece a «${otro.nombre}».`
      return
    }
  }

  // Sin código de barras: se asigna uno interno.
  if (!codigos.length) codigos = [siguienteCodigoInterno()]

  guardando.value = true
  try {
    const base = ['locales', auth.localId]
    const datos = {
      nombre: nom,
      codigos,
      precio: pre,
      stockMinimo: min,
      categoriaId: categoriaId.value || null,
      proveedorId: proveedorId.value || null,
    }
    const lote = writeBatch(db)

    if (esEdicion.value) {
      const p = props.producto
      const cambios = []
      if (nom !== p.nombre) cambios.push('nombre')
      if (pre !== p.precio) cambios.push(`precio ${formatoCLP(p.precio)} → ${formatoCLP(pre)}`)
      if (min !== p.stockMinimo) cambios.push('stock mínimo')
      if (codigos.join('|') !== (p.codigos ?? []).join('|')) cambios.push('códigos')
      if (datos.categoriaId !== (p.categoriaId ?? null)) cambios.push('categoría')
      if (datos.proveedorId !== (p.proveedorId ?? null)) cambios.push('proveedor')
      if (!cambios.length) {
        emit('cerrar')
        return
      }
      lote.update(doc(db, ...base, 'productos', p.id), datos)
      registrarActividad(lote, auth.perfil, {
        tipo: 'producto_editado',
        categoria: 'productos',
        mensaje: `Producto editado: ${nom} (${cambios.join(', ')})`,
        entidadId: p.id,
      })
    } else {
      const ref = doc(collection(db, ...base, 'productos'))
      lote.set(ref, { ...datos, porPeso: porPeso.value, stock: ini, activo: true, creado: serverTimestamp() })
      registrarActividad(lote, auth.perfil, {
        tipo: 'producto_creado',
        categoria: 'productos',
        mensaje: `Producto registrado: ${nom}`,
        entidadId: ref.id,
      })
      if (ini <= min) {
        registrarActividad(lote, auth.perfil, {
          tipo: 'stock_bajo',
          categoria: 'inventario',
          mensaje: `Stock bajo: ${nom} (quedan ${textoCantidad(ini, porPeso.value)}, mínimo ${textoCantidad(min, porPeso.value)})`,
          entidadId: ref.id,
        })
      }
      if (ini > 0) {
        lote.set(doc(collection(db, ...base, 'movimientos')), {
          tipo: 'inicial',
          productoId: ref.id,
          delta: ini,
          stockResultante: ini,
          motivo: 'Stock inicial',
          uid: auth.perfil.uid,
          createdAt: serverTimestamp(),
        })
      }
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
      aria-labelledby="titulo-producto"
      @submit.prevent="guardar"
    >
      <h2 id="titulo-producto">{{ esEdicion ? 'Editar producto' : 'Nuevo producto' }}</h2>

      <div class="rejilla">
        <div class="completo">
          <label for="p-nombre">Nombre</label>
          <input id="p-nombre" v-model="nombre" type="text" required />
        </div>

        <div class="completo">
          <label for="p-codigos">Códigos (de barras o internos; sepáralos con coma)</label>
          <input
            id="p-codigos"
            v-model="codigosTexto"
            type="text"
            placeholder="Déjalo vacío si no tiene código de barras"
          />
        </div>

        <div v-if="!esEdicion" class="completo">
          <label class="opcion">
            <input v-model="porPeso" type="checkbox" />
            Se vende por peso (fruta, verdura…)
          </label>
          <small class="suave">No se puede cambiar después de crear el producto.</small>
        </div>

        <div>
          <label for="p-precio">{{ porPeso ? 'Precio por kilo' : 'Precio' }}</label>
          <InputMonto id="p-precio" v-model="precio" required />
        </div>

        <div>
          <label for="p-minimo">Stock mínimo{{ porPeso ? ' (kilos)' : '' }}</label>
          <CampoCantidad id="p-minimo" v-model="stockMinimo" :por-peso="porPeso" required />
        </div>

        <div v-if="!esEdicion" class="completo">
          <label for="p-inicial">Stock inicial{{ porPeso ? ' (kilos)' : '' }}</label>
          <CampoCantidad id="p-inicial" v-model="stockInicial" :por-peso="porPeso" required />
        </div>

        <div>
          <label for="p-categoria">Categoría</label>
          <select id="p-categoria" v-model="categoriaId">
            <option value="">Sin categoría</option>
            <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.nombre }}</option>
          </select>
        </div>

        <div>
          <label for="p-proveedor">Proveedor</label>
          <select id="p-proveedor" v-model="proveedorId">
            <option value="">Sin proveedor</option>
            <option v-for="p in proveedores" :key="p.id" :value="p.id">{{ p.nombre }}</option>
          </select>
        </div>
      </div>

      <p v-if="esEdicion" class="suave">
        <template v-if="porPeso">Este producto se vende por peso. </template>
        El stock no se edita aquí: usa «Stock» en la lista para registrar ingresos o conteos.
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="acciones">
        <button type="button" class="secundario" @click="emit('cerrar')">Cancelar</button>
        <button type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </form>
  </div>
</template>
