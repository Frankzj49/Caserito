<script setup>
import { computed, ref } from 'vue'
import { doc, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuthStore } from '../../stores/auth'
import { useColeccion } from '../../composables/useColeccion'
import { textoCantidad } from '../../utils/cantidad'
import { formatoCLP } from '../../utils/formato'
import { registrarActividad } from '../../utils/actividad'
import ProductoFormModal from '../../components/ProductoFormModal.vue'
import StockModal from '../../components/StockModal.vue'

const auth = useAuthStore()
const { items: productos, cargando, error } = useColeccion('productos')
const { items: categorias } = useColeccion('categorias')
const { items: proveedores } = useColeccion('proveedores')

const busqueda = ref('')
const categoriaFiltro = ref('')
const mostrarInactivos = ref(false)
const errorAccion = ref('')

// Los códigos internos (INT-000001...) se asignan a los productos sin código de barras.
// En la lista se muestran solo los códigos de barras; el interno se ve al editar.
const codigosDeBarras = (p) => (p.codigos ?? []).filter((c) => !/^INT-\d+$/.test(c))

// Qué modal está abierto: { tipo: 'form' | 'stock', producto: objeto | null }
const modal = ref(null)

const nombreCategoria = computed(() => new Map(categorias.value.map((c) => [c.id, c.nombre])))
const nombreProveedor = computed(() => new Map(proveedores.value.map((p) => [p.id, p.nombre])))

const visibles = computed(() => {
  const t = busqueda.value.trim().toLowerCase()
  return productos.value
    .filter((p) => {
      if (!mostrarInactivos.value && p.activo === false) return false
      if (categoriaFiltro.value && p.categoriaId !== categoriaFiltro.value) return false
      if (!t) return true
      return (
        p.nombre.toLowerCase().includes(t) ||
        (p.codigos ?? []).some((c) => c.toLowerCase().includes(t))
      )
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
})

async function cambiarActivo(p) {
  errorAccion.value = ''
  const desactivar = p.activo !== false
  if (desactivar && !window.confirm(`¿Desactivar «${p.nombre}»? Dejará de aparecer en la caja.`)) {
    return
  }
  try {
    const lote = writeBatch(db)
    lote.update(doc(db, 'locales', auth.localId, 'productos', p.id), { activo: !desactivar })
    registrarActividad(lote, auth.perfil, {
      tipo: desactivar ? 'producto_desactivado' : 'producto_activado',
      categoria: 'productos',
      mensaje: `${desactivar ? 'Producto desactivado' : 'Producto activado'}: ${p.nombre}`,
      entidadId: p.id,
    })
    await lote.commit()
  } catch {
    errorAccion.value = 'No se pudo actualizar el producto.'
  }
}
</script>

<template>
  <section>
    <div class="encabezado">
      <h1>Productos</h1>
      <button @click="modal = { tipo: 'form', producto: null }">Nuevo producto</button>
    </div>

    <div class="herramientas">
      <input
        v-model="busqueda"
        type="search"
        placeholder="Buscar por nombre o código…"
        aria-label="Buscar productos"
      />
      <select v-model="categoriaFiltro" aria-label="Filtrar por categoría">
        <option value="">Todas las categorías</option>
        <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.nombre }}</option>
      </select>
      <label class="casilla">
        <input v-model="mostrarInactivos" type="checkbox" />
        Mostrar inactivos
      </label>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="errorAccion" class="error" role="alert">{{ errorAccion }}</p>
    <p v-if="cargando">Cargando productos…</p>

    <template v-else>
      <p class="suave">{{ visibles.length }} producto(s)</p>
      <div class="desplazable">
        <table class="tabla">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Códigos</th>
              <th>Categoría</th>
              <th>Proveedor</th>
              <th>Precio</th>
              <th>Stock</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in visibles" :key="p.id" :class="{ inactivo: p.activo === false }">
              <td>
                {{ p.nombre }}
                <span v-if="p.activo === false" class="insignia">Inactivo</span>
              </td>
              <td>
                <span v-if="codigosDeBarras(p).length">{{ codigosDeBarras(p).join(', ') }}</span>
                <span v-else class="suave">Sin código de barras</span>
              </td>
              <td>{{ nombreCategoria.get(p.categoriaId) ?? '—' }}</td>
              <td>{{ nombreProveedor.get(p.proveedorId) ?? '—' }}</td>
              <td>{{ formatoCLP(p.precio) }}<template v-if="p.porPeso"> / kg</template></td>
              <td>
                <template v-if="p.stock < 0">
                  <strong class="alerta">Sin stock</strong><br />
                  <small class="alerta">{{ textoCantidad(-p.stock, p.porPeso) }} {{ p.porPeso ? 'vendidos' : 'vendidas' }} sin registro</small>
                </template>
                <template v-else>
                  <span :class="{ alerta: p.stock <= p.stockMinimo }">{{ textoCantidad(p.stock, p.porPeso) }}</span>
                </template>
              </td>
              <td class="acciones-fila">
                <button class="secundario chico" @click="modal = { tipo: 'form', producto: p }">
                  Editar
                </button>
                <button class="secundario chico" @click="modal = { tipo: 'stock', producto: p }">
                  Stock
                </button>
                <button class="secundario chico" @click="cambiarActivo(p)">
                  {{ p.activo === false ? 'Activar' : 'Desactivar' }}
                </button>
              </td>
            </tr>
            <tr v-if="!visibles.length">
              <td colspan="7" class="suave">No hay productos que coincidan.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <ProductoFormModal
      v-if="modal?.tipo === 'form'"
      :producto="modal.producto"
      :productos="productos"
      :categorias="categorias"
      :proveedores="proveedores"
      @cerrar="modal = null"
    />
    <StockModal
      v-if="modal?.tipo === 'stock'"
      :producto="productos.find((x) => x.id === modal.producto.id) ?? modal.producto"
      @cerrar="modal = null"
    />
  </section>
</template>
