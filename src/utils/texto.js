// Comparación de textos SIN dependencias de Firebase ni de Vue (así se puede probar sola).

// Minúsculas y sin tildes, diéresis ni virgulilla: «Azúcar» → «azucar», «Piña» → «pina».
// Solo sirve para comparar al buscar; nunca se guarda ni se muestra.
export function normalizarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFD') // separa cada letra de su tilde
    .replace(/[\u0300-\u036f]/g, '') // y quita las tildes
    .toLowerCase()
    .trim()
}
