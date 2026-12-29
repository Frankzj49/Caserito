# Caserito — contexto del proyecto para Claude Code

Sistema web de **punto de venta y gestión** para locales comerciales pequeños en Chile (minimarkets, negocios de barrio), con soporte para varios locales. Es un producto real, no un trabajo académico: nació de un proyecto de título anterior del que solo se rescató una parte.

La persona que lo desarrolla es analista programador (JavaScript, HTML/CSS, Python, Django, SQL, Firestore) y trabaja con IA en VS Code. Todo se conversa y documenta **en español**.

## Cómo trabajar con esta persona (importante)

1. **Analiza antes de modificar.** Explica brevemente qué ocurre, las alternativas y por qué eliges una. Si falta información para decidir, **pregunta antes de asumir**.
2. **Estructura de respuesta en tareas técnicas:** Análisis → Solución propuesta → Archivos afectados → Implementación → Explicación → Pruebas → Posibles problemas.
3. **No cambies la arquitectura sin explicar el motivo.** No reemplaces Firebase. No inventes funcionalidades que no existan o no se hayan acordado. No elimines código sin explicar qué y por qué.
4. **Justifica cada decisión** (seguridad, rendimiento, mantenimiento, alternativas descartadas): la persona debe poder defenderla.
5. Si encuentras un problema en lo que se pide, **dilo claramente**. Prefiere la solución simple y mantenible.
6. **Antes de una etapa grande:** propone el alcance y haz las preguntas de negocio necesarias antes de escribir mucho código.
7. Si otra herramienta o IA hizo cambios, no los asumas: revisa el código y las bitácoras.
8. No des por hecho que algo funciona sin comprobarlo: ejecuta las pruebas (ver "Verificación") y di con honestidad qué pudiste comprobar y qué no.
9. **Antes de empezar cualquier trabajo, mira qué hay en GitHub.** En este repositorio trabajan varias sesiones de Claude a la vez (en el computador, en Claude Code y en claude.ai) y ninguna ve lo que hace la otra: ya se duplicó una etapa completa y dos bitácoras quedaron con el mismo número. Ejecuta `git fetch origin`, mira `git log --oneline HEAD..origin/main`, `git branch -r` y los Pull Requests abiertos (`gh pr list`). Si algo toca lo mismo que vas a hacer, avisa a la persona antes de escribir código. Parte siempre de `origin/main` actualizado, trabaja en una rama propia y numera la bitácora con el siguiente número libre de `docs/bitacoras/`. Nunca uses `git push --force` para resolver un push rechazado: investiga primero qué hay en el remoto.

## Pila tecnológica

- **Frontend:** Vue 3 + Vite + Pinia + Vue Router, en **JavaScript** (sin TypeScript por ahora), CSS propio (sin librería de componentes).
- **Backend:** Firebase — Authentication (correo y contraseña), Cloud Firestore y Hosting. **No hay servidor propio ni Cloud Functions** (plan gratuito de Firebase). No agregarlos sin acordarlo.
- **Pruebas:** Vitest + `@firebase/rules-unit-testing` contra los emuladores.
- Interfaz y mensajes en **español de Chile** (`es-CL`); zona horaria `America/Santiago`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo (http://localhost:5173) |
| `npm run build` | Compila a `dist/` |
| `npm run emulators` | Emuladores: Auth 9099, Firestore 8080, Hosting 5000, panel 4000 |
| `npm run seed` | Carga el local de ejemplo en los emuladores (fuerza los emuladores; nunca toca producción) |
| `npm run test:rules` | Pruebas de las reglas de seguridad (**requiere los emuladores encendidos**) |
| `npm run test:unit` | Pruebas de la lógica pura (ventas, montos, búsqueda) |

Cuentas de ejemplo (solo emulador): `admin@demo.test`, `caja1@demo.test`, `caja2@demo.test`, contraseña `Demo1234!`. PIN de empleados: Ana Pérez `1111`, Luis Soto `2222`. Los datos del emulador se pierden al apagarlo: repetir `npm run seed`.

La configuración va en `.env.local` (una variable por línea, **sin comillas**; ver `.env.example`). Con `VITE_USE_EMULATORS=true` la app usa los emuladores. **Nunca leer ni subir `.env.local`.**

## Estructura

```
src/
  components/   Ventanas y piezas reutilizables (PinPad, InputMonto, modales, PuntoDeVenta…)
  composables/  useColeccion (escucha en tiempo real), useAutorizacion
  firebase/     index.js (inicialización) y cuentas.js (alta de cuentas de caja)
  router/       Rutas y guardas por rol
  stores/       Pinia: auth (sesión y perfil) y notificaciones
  styles/       CSS propio
  utils/        Lógica pura y de negocio: venta, cantidad, monto, texto, pin, accesos, actividad, tiempo…
  views/        LoginView, CajaView y views/admin/*
  marca.js      Nombre del producto (único lugar)
tests/rules/    Pruebas de firestore.rules
tests/unit/     Pruebas de la lógica pura
scripts/seed-emulador.js
docs/bitacoras/ Bitácoras de decisiones (Word 01–16)
firestore.rules
```

Nota: `src/views/HomeView.vue` es un archivo obsoleto que debe borrarse.

## Roles y modelo de datos

Dos roles: **`admin`** (correo y contraseña reales) y **`caja`** (una cuenta de Firebase por caja; los empleados se identifican con un **PIN de 4 dígitos único en el local** dentro de esa sesión). Todo lo de un local cuelga de `locales/{localId}` (diseño "consciente del local": sirve para un proyecto compartido o uno por local; la decisión de infraestructura sigue abierta).

| Ruta | Contenido |
|---|---|
| `usuarios/{uid}` | `localId`, `rol`, `cajaId` (cajas), `nombre`, `activo` |
| `locales/{id}/cajas` | nombre, prefijo (C1…), cuenta de acceso, `activa`, `secuenciaVenta` |
| `…/empleados` | nombre, hash del PIN (PBKDF2-SHA256, 100.000 iteraciones, sal propia), `activo` |
| `…/productos` | nombre, `codigos[]` (barras o internos `INT-000001`), precio, stock, stock mínimo, categoría, proveedor, `porPeso` (si es `true`: precio por kilo y stock en gramos) |
| `…/categorias`, `…/proveedores` | listas administradas |
| `…/turnos` | caja, estado (abierto/cerrado), monto inicial, empleado, cierre y resumen |
| `…/ventas` | inmutables; número (C1-0001), líneas, neto, IVA, total, método de pago, estado (completada/anulada), autorizaciones |
| `…/movimientos` | cada cambio de stock |
| `…/movimientosEfectivo` | retiros e ingresos de efectivo del turno |
| `…/actividad` | registro de acciones (alimenta las notificaciones); campo `expiraEn` (30 días) |
| `…/autorizaciones` | solicitudes de la caja y respuesta del administrador |

## Reglas de negocio acordadas (no cambiar sin preguntar)

- **Montos: pesos chilenos enteros.** Los **precios ya incluyen IVA (19 %)**: el IVA se *extrae* (`neto = round(total / 1,19)`), no se suma. Sin redondeo automático del efectivo.
- **Cada producto tiene siempre un código** (barras o interno autogenerado); id de documento estable + lista de códigos. Unicidad validada en la aplicación.
- **Venta por peso** (`porPeso: true`, fruta y verdura): el precio es por kilo y toda cantidad (stock, mínimo, carro, venta, movimientos) se guarda en **gramos enteros**; en pantalla siempre se ven kilos. El importe se redondea al peso más cercano. Tope de **50 kg** por línea (`MAX_GRAMOS`). `porPeso` se elige al crear el producto y **no se cambia después** (mezclaría unidades con gramos). El cajero escribe el peso; no hay balanza conectada.
- **El stock puede quedar negativo** (se vende igual). Un negativo es un descuadre, no mercadería: se muestra como "vendidas sin registro" / "Sin stock", **nunca como cantidad negativa**. Se regulariza con conteo físico.
- **Cajas y empleados no se borran, solo se desactivan.** Las ventas no se editan; solo se anulan.
- **Turno:** apertura con efectivo inicial y PIN; cierre con conteo. Efectivo esperado = inicial + ventas en efectivo + ingresos − retiros (anuladas excluidas). La diferencia se registra y avisa, no bloquea el cierre.
- **Número de venta por caja** (`C1-0001`).
- **Comprobante interno**, no boleta tributaria (la boleta la emite la máquina de tarjetas). No usar la palabra "boleta" en la interfaz.
- **Autorizaciones del administrador** (aprobación remota en tiempo real): quitar producto/vaciar carro, descuento en pesos sobre un producto, cambio de precio en la venta, anular venta. Cada aprobación vale **10 minutos**. Solo se anulan ventas del **turno actual**. Cambiar cantidad es libre (mínimo 1) y queda registrado, pero **quita el descuento de esa línea** (también al volver a escanear el producto): se aprobó para otra cantidad y hay que pedirlo de nuevo. Al vaciarse el carro empieza una venta nueva: no arrastra cambios, productos quitados ni autorizaciones. La caja puede **cancelar** su solicitud mientras esté pendiente (el administrador ya no podrá aprobarla). Si se recarga la caja mientras espera una **anulación**, la espera se retoma sin reiniciar los 10 minutos; las solicitudes del carro no se retoman, porque el carro se pierde al recargar.
- **Lector de códigos en la caja**: el efectivo recibido no puede superar el total en más de **$50.000** (`MARGEN_RECIBIDO`; el billete mayor es de $20.000), para no registrar un código escaneado como si fuera dinero. Un código escaneado en el campo Cantidad agrega el producto y no cambia la cantidad. Con una venta en curso no se puede cerrar sesión, y el navegador avisa al recargar o cerrar la pestaña. Lo mismo en los campos de dinero de la apertura, el cierre y los retiros/ingresos: si el monto supera el límite (`LIMITE_EFECTIVO_INICIAL` y `LIMITE_MOVIMIENTO` = $100.000; diferencia del cierre > `LIMITE_DIFERENCIA_CIERRE` = $50.000, en `utils/monto.js`), aparece `ConfirmarMonto.vue` con el foco en «Revisar el monto», para que un segundo Enter del lector no confirme. No se bloquea nada: solo se pide confirmar.
- **Sin modo sin conexión** en la primera versión. Si el equipo no tiene red, la caja bloquea el cobro. Si hay red local pero no llega a Internet, la venta queda guardada en el navegador de la caja, avisa a los 15 segundos que no se repita y se envía sola al volver Internet (incluso si se cierra y se reabre el navegador); mientras tanto la barra muestra «N ventas sin enviar» y el administrador no la ve en su panel. Esas ventas se pierden si se usa una ventana de incógnito, se borran los datos del navegador o se cambia de equipo antes de sincronizar.
- La caja solo ve el inventario; solo el administrador crea cuentas de caja y empleados. Altas de locales y administradores no se hacen desde la app.

## Seguridad: lo que hay que respetar

- **Las reglas de Firestore son la seguridad real**; las guardas del router solo guían la interfaz. Todo cambio de reglas lleva pruebas nuevas en `tests/rules/`. No aflojar una regla "para que funcione".
- **Venta = un solo lote atómico** (`utils/registrarVenta.js`): venta + `secuenciaVenta` +1 + stock con `increment(-n)` y `ultimaVentaId` + movimientos + actividad. Las reglas exigen ese conjunto; si cambias algo, ajusta reglas y pruebas juntas. Probado hasta 40 líneas por venta.
- **Anulación** (`utils/anulacion.js`): lote que marca la venta anulada y devuelve el stock; exige autorización aprobada de esa venta y caja, vigente (10 min) y turno abierto. El id de la solicitud en curso se recuerda en `localStorage` (por turno) para retomarla en `CajaView.vue`.
- Horas con `serverTimestamp()`. Toda acción importante registra actividad con `registrarActividad` **en el mismo lote**.
- Limitaciones aceptadas: las reglas no verifican la cantidad exacta descontada; descuentos, cambios de precio y quitar productos los exige la app (quedan auditados en la venta); el hash del PIN es legible por la caja; el bloqueo por intentos de PIN vive en la pantalla.

## Convenciones de código

- Vue 3 con `<script setup>`. Sin TypeScript, sin librerías de componentes ni de gráficos.
- **Dinero:** mostrar con `formatoCLP`; capturar con `InputMonto` (muestra `$` y puntos de miles). Lógica numérica en `utils/venta.js` y `utils/monto.js`, sin dependencias de Firebase ni Vue.
- **Cantidades:** mostrar con `textoCantidad(cantidad, porPeso)` y calcular con `importe(precio, cantidad, porPeso)` (`utils/cantidad.js`); nunca `precio * cantidad` a mano. En formularios de stock, `CampoCantidad`.
- **Tiempo real:** `useColeccion('nombre')`. Evita consultas sin límite (en ventas, siempre por rango y con `limit`).
- **Ventanas de la caja:** usar `Ventana.vue` (`<dialog>` nativo: Tab no se escapa, Escape cierra, el foco vuelve). Pasar `bloqueada` mientras se guarda algo. Las del panel de administración aún usan `.fondo-modal`.
- **Colores de accesibilidad** en `base.css`: `--color-foco` y `--color-borde-campo` deben mantener al menos 3:1 sobre el fondo; `--color-borde` es solo decorativo.
- Nombre del producto solo en `src/marca.js`.
- **Gotchas de Vue:** `window` no existe en plantillas (usa una función en el script); para enfocar un hijo, `defineExpose({ focus })`.
- Textos en español claro, pensados para comercio pequeño. Primero que funcione, después lo visual.
- Git: una rama por etapa (`feature/…`), `main` siempre funcionando, commits en español con prefijo (`feat:`, `fix:`, `docs:`, `chore:`). **Nunca `push --force`**; nunca commitear `.env*` ni `node_modules`.

## Verificación antes de dar algo por terminado

1. `npm run test:unit` y, con emuladores encendidos, `npm run test:rules` (hoy 121 pruebas de reglas y 63 unitarias; deben pasar todas).
2. `npm run build` sin errores.
3. Probar el flujo en el navegador con `npm run seed` (admin en ventana normal, caja en incógnito: comparten sesión).
4. Las líneas `PERMISSION_DENIED` en la salida de las pruebas de reglas son **normales** (pruebas de "no debe poder"); importa el resumen final.
5. `npm audit` muestra 4 avisos altos en `@grpc/grpc-js` (vía firebase): **no ejecutar `npm audit fix --force`** (instalaría firebase 9). No está en el bundle; revisar antes de publicar.

## Estado y hoja de ruta

**Hecho:** login con roles; panel admin (resumen, productos con ajuste de stock, categorías, proveedores, cajas, empleados, notificaciones, autorizaciones); pantalla de caja (PIN, turno, venta, cobro, comprobante, retiros e ingresos, cierre, descuentos, cambio de precio, anulación). La etapa de autorizaciones se probó con dos ventanas (navegador automatizado y emuladores). Aviso «N ventas sin enviar» en la barra de la caja y margen del efectivo en $50.000 (rama `feature/ventas-sin-enviar`).

**Pendiente:** dashboard completo (ventas del día, gráficos de 7 días y por hora con CSS puro, más vendidos, estado de cajas, períodos); importación del inventario por CSV; imágenes de productos (por evaluar); aviso sonoro de solicitudes; endurecer en reglas descuentos y cambios de precio; modo sin conexión (futuro).

**Antes de publicar:** restringir la clave de API, activar TTL en `actividad.expiraEn`, backups de Firestore, revisar dependencias, decidir el ID del proyecto Firebase (permanente) y verificar disponibilidad del nombre "Caserito" (INAPI, dominios, GitHub).

## Documentación

Las decisiones y sus justificaciones están en `docs/bitacoras/` (Word, 01 a 16). Léelas cuando necesites entender el porqué de algo. Al cerrar una etapa con decisiones nuevas, deja un resumen (acuerdos, alternativas descartadas, pendientes) en `docs/bitacoras/` y mantén este archivo y el `README.md` al día cuando cambie la estructura o una regla de negocio.
