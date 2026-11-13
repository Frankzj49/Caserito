<script setup>
import { nextTick, ref, watch } from 'vue'
import { contarDigitos, formatearMonto, normalizarEntrada, posicionDelCursor } from '../utils/monto'

const props = defineProps({
  modelValue: { type: [Number, String], default: '' },
  id: { type: String, default: undefined },
  required: { type: Boolean, default: false },
  placeholder: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const campo = ref(null)
const texto = ref(formatearMonto(props.modelValue))

// Si el valor cambia desde fuera (por ejemplo un botón de "Exacto"), se refleja aquí.
watch(
  () => props.modelValue,
  (valor) => {
    const formateado = formatearMonto(valor)
    if (formateado !== texto.value) texto.value = formateado
  },
)

async function alEscribir(evento) {
  const el = evento.target
  const digitosAntes = contarDigitos(el.value.slice(0, el.selectionStart ?? el.value.length))
  const numero = normalizarEntrada(el.value)

  texto.value = formatearMonto(numero)
  emit('update:modelValue', numero)

  await nextTick()
  el.value = texto.value
  const pos = posicionDelCursor(texto.value, digitosAntes)
  el.setSelectionRange(pos, pos)
}

defineExpose({ focus: () => campo.value?.focus() })
</script>

<template>
  <div class="campo-monto">
    <span class="campo-monto__signo" aria-hidden="true">$</span>
    <input
      :id="id"
      ref="campo"
      :value="texto"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :required="required"
      :placeholder="placeholder"
      @input="alEscribir"
    />
  </div>
</template>
