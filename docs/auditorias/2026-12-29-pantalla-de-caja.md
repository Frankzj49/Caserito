# Caserito: auditoría de la pantalla de caja

Fecha: 29 de diciembre de 2026 · Rama auditada: `main` (commit `f1a3410`) · La caja se usará en **PC**.

La auditoría **no cambió código**. Puntaje: 14/20, "Aceptable" (accesibilidad 3, rendimiento 3, colores 2, adaptación 3, coherencia 3; de 0 a 4).

## Antes de empezar

- Leer `CLAUDE.md` del repositorio, hacer `git fetch origin` y revisar ramas y Pull Requests.
- Analizar y proponer antes de modificar.
- Trabajar en una rama propia, por ejemplo `fix/lector-montos`. No hacer commit ni subir sin que se pida.
- La rama `feature/modo-demo` tiene el modo demo y este documento. Ver la última sección.

## Errores encontrados

### P1. El lector de códigos puede escribir dinero en el cierre de turno

- **Archivos:** `src/components/CierreModal.vue`, `src/components/InputMonto.vue`, `src/utils/monto.js`.
- **Reproducción:** abrir «Cerrar turno» y, con el foco en «Efectivo contado», escanear (o escribir `7800000000012` y Enter).
- **Resultado observado:** el campo queda en $780.000.000 (`MAX_DIGITOS = 9` corta el resto), muestra "Sobran $779.968.000" con $32.000 esperados, y el Enter envía el formulario.
- **Alcance de la prueba:** ventana montada por separado; no se guardó en Firestore. Por el código, las reglas no limitan ese monto.
- **Relacionado, visto solo en el código:** `AbrirTurno.vue` usa el mismo campo con foco automático. `EfectivoModal.vue` también lo usa. El cobro sí está protegido (`MARGEN_RECIBIDO = 50000`).

**Propuesta**

| Ventana | Cuándo pedir confirmación |
|---|---|
| Cierre | Diferencia mayor a $50.000 |
| Apertura | Efectivo inicial mayor a $200.000 (cifra supuesta, confirmar) |
| Retiro o ingreso | Monto mayor a $200.000 (cifra supuesta, confirmar) |

- El foco de la confirmación queda en «Revisar el monto», para que un segundo Enter del lector no confirme.
- No se bloquea el cierre: la regla de negocio dice que la diferencia se registra y avisa.
- Poner los límites en `utils/` y cubrirlos con pruebas unitarias.

### P1. «Sin conexión» y «ventas sin enviar» casi no destacan

- **Archivos:** `src/views/CajaView.vue`, `src/styles/personal.css` (`.insignia.off`), `src/styles/base.css` (`--color-suave`).
- Etiquetas grises y pequeñas con contraste 4,1:1 (WCAG AA pide 4,5:1). La hora "desde…" del empleado queda en 4,0:1.
- **Propuesta:** estilo de advertencia propio para la caja (sin cambiar `.insignia.off`, que puede usarse en el panel) y oscurecer `--color-suave`, por ejemplo a `#5b6270`. Esa variable también afecta al panel de administración.

### P2

| Problema | Propuesta |
|---|---|
| Los avisos se crean junto con su texto (`v-if`); un lector de pantalla puede no anunciarlos | Contenedor `role="status"` siempre presente |
| Con mouse, «Descuento» mide 20 px de alto y −/+ 28 px (cumple AA por espaciado) | Agrandar un poco |
| Cada producto del carro ocupa tres filas; a 1024×768 se ven unos 4 | Compactar la línea |
| Escanear con el cursor en «Motivo» de una autorización puede enviar la solicitud (visto en el código, no probado) | Rechazar motivos que sean solo un número largo |
| PIN: el bloqueo se vuelve a anunciar cada segundo y los dígitos ingresados no se anuncian | Ajustar ambos anuncios |

### P3

- Bajo 861 px de ancho, el total y «Cobrar» quedan muy abajo (en PC solo si se achica la ventana).
- Colores escritos a mano y repetidos (`#efe7f7`).
- Falta un `h1` y el orden de los títulos no es correlativo.
- Un clic fuera de la ventana borra lo escrito en cierre o retiro.

## Lo que está bien (conservar)

- Ventanas con `<dialog>` nativo: el foco no se escapa y vuelve al cerrar.
- Buscador usable con flechas y lector; recupera el foco.
- En táctil, los botones medidos tienen al menos 44 px de alto.
- Buen contraste del anillo de foco y de los bordes de campos.

## Sin comprobar

Lector de pantalla, lector de códigos real, equipo táctil, la aplicación completa con Firebase y el resto de las ventanas renderizadas. No se corrió el detector automático de impeccable.

## Cómo verificar los cambios

1. `npm run test:unit` y, con emuladores, `npm run test:rules`.
2. `npm run build` sin errores.
3. Con `npm run seed`: escribir un código de 13 cifras en apertura, cierre y retiro; comprobar que pide confirmación y que Enter no confirma.

## Demo pública: qué considerar

La demo tendrá cuentas compartidas de administrador y caja.

| Riesgo | Efecto | Qué hacer |
|---|---|---|
| Un visitante cambia o desactiva datos (productos, cajas, empleados, PIN) | El siguiente encuentra la demo rota | Ejecutar `npm run demo:restaurar` seguido |
| Un visitante deja un turno abierto o una venta registrada | Otro entra a un estado a medias | Lo mismo |
| Texto ofensivo en nombres o motivos | Lo ven otros visitantes | Restaurar y revisar antes de compartir el enlace |
| Alguien cambia la contraseña de las cuentas desde las herramientas del navegador | Los botones de entrada dejan de funcionar | El script de restauración recrea las cuentas |
| Uso excesivo del plan gratuito | La demo se detiene hasta que se renueve la cuota | Mantener el proyecto en el plan Spark, sin facturación |
| Monto enorme en apertura o cierre (error P1) | Cifras absurdas a la vista | Corregir antes de publicar (recomendado, no obligatorio) |

## Estado de la demo (rama `feature/modo-demo`)

Hecho y subido a GitHub en `feature/modo-demo` (todavía sin unir a `main`): botones «Entrar como administrador» y «Entrar a la caja» (`LoginView.vue`), compilación `build:demo` hacia `dist-demo` con `firebase.demo.json`, protección en `vite.config.js` para usar solo el proyecto `caserito-demo`, y script `demo:restaurar`. Las pruebas unitarias (58) y las compilaciones pasaron; no se probaron las reglas, la entrada con los botones ni el script contra Firebase.

Pendiente: publicar, tomar capturas y completar el README del repositorio público `Caserito_Demo`.

Esos archivos no se cruzan con los de las correcciones de arriba.
