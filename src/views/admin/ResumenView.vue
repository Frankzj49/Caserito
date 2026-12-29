<script setup>
import { computed } from 'vue'
import { useColeccion } from '../../composables/useColeccion'
import { importe } from '../../utils/cantidad'
import { formatoCLP } from '../../utils/formato'

const { items: productos, cargando, error } = useColeccion('productos')

const activos = computed(() => productos.value.filter((p) => p.activo !== false))

// Los avisos y la actividad viven en la campana; aquí solo se muestran los datos.
const bajos = computed(() => activos.value.filter((p) => p.stock >= 0 && p.stock <= p.stockMinimo))
const porRegularizar = computed(() => activos.value.filter((p) => p.stock < 0))
// Valor del inventario a precio de venta (solo stock positivo).
const valorInventario = computed(() =>
  activos.value.reduce((suma, p) => suma + (p.stock > 0 ? importe(p.precio, p.stock, p.porPeso) : 0), 0),
)
</script>

<template>
  <section>
    <h1>Resumen</h1>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="cargando">Cargando inventario…</p>

    <template v-else>
      <div class="tarjetas">
        <div class="dato">
          <span class="etiqueta">Productos activos</span>
          <span class="valor">{{ activos.length }}</span>
        </div>
        <div class="dato">
          <span class="etiqueta">Con stock bajo</span>
          <span class="valor">{{ bajos.length }}</span>
        </div>
        <div class="dato">
          <span class="etiqueta">Por regularizar</span>
          <span class="valor">{{ porRegularizar.length }}</span>
        </div>
        <div class="dato">
          <span class="etiqueta">Valor del inventario (precio de venta)</span>
          <span class="valor">{{ formatoCLP(valorInventario) }}</span>
        </div>
      </div>

      <p class="suave">Los avisos de stock y la actividad del local están en la campana 🔔.</p>
    </template>
  </section>
</template>
