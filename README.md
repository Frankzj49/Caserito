# Caserito

Sistema web de **punto de venta y gestión** para locales comerciales pequeños en Chile: inventario, ventas, cajas, turnos, empleados y roles, con soporte para varios locales.

> **Estado:** en desarrollo (versión 0.1). Repositorio privado.

## ¿Qué es?

Caserito busca que un minimarket o negocio de barrio pueda llevar su inventario y sus ventas sin complicarse con tecnología nueva: pantallas simples, flujos rápidos en caja y un panel claro para quien administra. Es un producto real; nació de un proyecto de título anterior cuyo código se rescató solo en parte.

## Funcionalidades

**Panel del administrador**
- Inicio de sesión con redirección según el rol.
- Resumen del inventario (productos activos, stock bajo, por regularizar y valor del inventario).
- Productos: listar, buscar, crear, editar, activar o desactivar, con varios códigos por producto (de barras o internos para los que no traen). Por unidad o por peso (precio por kilo).
- Ajuste de stock con ingresos y conteos físicos, siempre con registro de quién y cuándo.
- Categorías y proveedores.
- Cajas: alta con su acceso generado, activar, desactivar y restablecer acceso.
- Empleados con PIN de 4 dígitos, únicos en el local.
- Notificaciones (campana): actividad con hora y apartado, pendientes de stock, filtro por categoría.
- Autorizaciones: bandeja de solicitudes de las cajas con aprobar y rechazar, solicitudes vencidas e historial.

**Pantalla de caja**
- Identificación del empleado con PIN y apertura de turno con efectivo inicial.
- Búsqueda por nombre o con lector de códigos de barras; accesos rápidos para productos sin código.
- Carrito con cambio de cantidad, cobro en efectivo (con vuelto) o tarjeta, e IVA incluido en el precio.
- Comprobante interno imprimible (no es una boleta tributaria).
- Retiros e ingresos de efectivo durante el turno.
- Ventas del turno y cierre de turno con conteo de efectivo y diferencia.
- Operaciones que requieren la aprobación del administrador: quitar productos o vaciar el carro, descuentos en pesos sobre un producto, cambio de precio en la venta y anulación de ventas del turno. La caja espera la respuesta en tiempo real. Si cambia la cantidad de un producto con descuento, el descuento se quita y hay que pedirlo de nuevo. La caja puede cancelar una solicitud pendiente, y si se recarga mientras espera una anulación, retoma la espera.
- Venta por peso: al elegir el producto se pide el peso en kilos (hasta 50 kg por línea) y se muestra el importe.
- Protecciones con el lector: no se registra un efectivo recibido que supere el total en más de $50.000, y un código escaneado en el campo Cantidad agrega el producto sin cambiar la cantidad.
- Sin Internet: la caja no cobra si el equipo no tiene red. Si hay red local pero no llega a Internet, la venta queda guardada en el navegador, la barra muestra «N ventas sin enviar» y se envía sola al volver la conexión (no uses ventanas de incógnito en la caja).
- Con una venta en curso no se puede cambiar de empleado, cerrar el turno ni cerrar sesión, y el navegador avisa antes de recargar o cerrar la pestaña.
- Accesibilidad: búsqueda sin tildes, resultados que se recorren con las flechas, foco más visible y botones más grandes en pantallas táctiles.
- Después de 5 PIN incorrectos seguidos, el teclado se bloquea 30 segundos.
- Hasta 40 productos distintos por venta.

**Pendiente (hoja de ruta)**
- Dashboard completo con ventas e historial.
- Importación del inventario desde CSV.
- Modo sin conexión (la versión actual requiere Internet).

## Tecnologías

- **Frontend:** Vue 3, Vite, Pinia y Vue Router, en JavaScript.
- **Backend:** Firebase (Authentication, Cloud Firestore y Hosting), sin servidor propio.
- **Pruebas:** Vitest y `@firebase/rules-unit-testing` contra los emuladores de Firebase.

## Requisitos

- [Node.js](https://nodejs.org/) reciente (Vite lo exige; `npm install` avisa si la versión no sirve).
- [Firebase CLI](https://firebase.google.com/docs/cli): `npm install -g firebase-tools`.
- Java (JDK) 25 o superior: lo necesita el emulador de Firestore y las versiones actuales de Firebase CLI rechazan las anteriores.

## Puesta en marcha

```bash
git clone <url-del-repositorio>
cd <carpeta>
npm install
```

1. Copia `.env.example` como `.env.local`. Tal como viene sirve para trabajar con los emuladores.
   Para usar un proyecto real, pon `VITE_USE_EMULATORS=false` y completa los valores de su app web.
   Una variable por línea, **sin comillas ni espacios** alrededor del `=`.
2. Con `VITE_USE_EMULATORS=true` la aplicación usa los emuladores locales y no toca datos reales.
3. En una terminal: `npm run emulators` (panel de los emuladores en <http://localhost:4000>).
4. En otra terminal: `npm run seed` (carga un local de ejemplo) y luego `npm run dev`.
5. Abre <http://localhost:5173>.

> Los datos de los emuladores se pierden al apagarlos: hay que volver a ejecutar `npm run seed`.

### Cuentas de ejemplo (solo en el emulador)

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@demo.test` | `Demo1234!` |
| Caja 1 | `caja1@demo.test` | `Demo1234!` |
| Caja 2 | `caja2@demo.test` | `Demo1234!` |

PIN de los empleados: Ana Pérez `1111` y Luis Soto `2222`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila para producción en `dist/` |
| `npm run preview` | Sirve la compilación localmente |
| `npm run emulators` | Emuladores de Firebase (Auth, Firestore y Hosting) |
| `npm run seed` | Carga el local de ejemplo en los emuladores (nunca en el proyecto real) |
| `npm run test:rules` | Pruebas de las reglas de seguridad (requiere los emuladores encendidos) |
| `npm run test:unit` | Pruebas de la lógica de ventas, de cantidades y pesos, de montos y de la búsqueda sin tildes |

## Demo pública (proyecto `caserito-demo`)

Proyecto de Firebase aparte, con datos ficticios. Una vez: copiar `.env.demo.example` como `.env.demo.local` y descargar la clave de servicio de `caserito-demo` (guardarla **fuera del repositorio**).

```bash
npm run build:demo
firebase deploy --config firebase.demo.json --project caserito-demo
# Cargar o restaurar los datos (borra todo lo de la demo). En PowerShell:
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\claves\caserito-demo.json"
npm run demo:restaurar
```

## Estructura

```
.
├── docs/bitacoras/        Bitácoras de decisiones (Word)
├── scripts/
│   └── seed-emulador.js   Datos de ejemplo para los emuladores
├── src/
│   ├── components/        Ventanas y piezas reutilizables
│   ├── composables/       Colecciones en tiempo real y solicitudes de autorización
│   ├── firebase/          Inicialización de Firebase y alta de cuentas de caja
│   ├── router/            Rutas y guardas por rol
│   ├── stores/            Estado (sesión y notificaciones)
│   ├── styles/            Estilos (CSS propio)
│   ├── utils/             Lógica de ventas, cantidades y pesos, efectivo, PIN, formatos y actividad
│   ├── views/             Pantallas (login, caja y panel del administrador)
│   ├── marca.js           Nombre del producto (único lugar)
│   └── main.js
├── tests/
│   ├── rules/             Pruebas de las reglas de Firestore
│   └── unit/              Pruebas de la lógica
├── firebase.json
├── firestore.rules        Reglas de seguridad
└── firestore.indexes.json
```

## Modelo de datos (resumen)

Todo lo que pertenece a un local cuelga de `locales/{localId}`, y las reglas impiden que un local vea a otro.

| Colección | Contenido |
|---|---|
| `usuarios/{uid}` | A qué local pertenece cada cuenta, su rol (`admin` o `caja`) y si está activa |
| `locales/{id}/cajas` | Cada caja: prefijo del número de venta, contador y cuenta de acceso |
| `locales/{id}/empleados` | Nombre y PIN (con hash PBKDF2 y sal propia) |
| `locales/{id}/productos` | Precio y stock (enteros; en los productos por peso, precio por kilo y stock en gramos), códigos, categoría y proveedor |
| `locales/{id}/categorias`, `proveedores` | Listas administradas |
| `locales/{id}/turnos` | Apertura, cierre, efectivo contado, esperado y diferencia |
| `locales/{id}/ventas` | Ventas inmutables, con número por caja (`C1-0001`) |
| `locales/{id}/movimientos` | Cada cambio de stock |
| `locales/{id}/movimientosEfectivo` | Retiros e ingresos de efectivo |
| `locales/{id}/actividad` | Registro de acciones (notificaciones), con borrado automático a los 30 días |
| `locales/{id}/autorizaciones` | Solicitudes de la caja al administrador y su respuesta, o su cancelación (cada aprobación vale 10 minutos) |

Los montos son **pesos chilenos enteros** y los precios **incluyen IVA** (el IVA se extrae del total).

## Seguridad

- Dos roles: `admin` y `caja`. La interfaz solo guía; **la seguridad real son las reglas de Firestore** (`firestore.rules`), cubiertas por pruebas automáticas.
- Los administradores y los locales **no se crean desde la aplicación**: los da de alta el dueño del producto (ver más abajo).
- El administrador solo puede crear cuentas de caja de su propio local. Las cajas y los empleados no se eliminan, solo se desactivan.
- Las ventas no se editan ni se borran. El stock solo baja junto con una venta registrada en el mismo lote.
- Anular una venta exige una autorización aprobada, vigente (10 minutos) y que la venta sea del turno abierto. Quitar productos, descuentos y cambios de precio los exige la aplicación y quedan registrados con sus autorizaciones en la venta.
- La clave de API de una app web de Firebase no es un secreto, pero conviene restringirla por dominio antes de publicar.
- Nunca subir `.env.local` al repositorio.

### Alta de un local nuevo (manual)

1. Crear la cuenta del administrador en Firebase Authentication.
2. Crear el documento `locales/{localId}` con el nombre del local.
3. Crear `usuarios/{uid}` con `{ localId, rol: "admin", nombre, activo: true }`.
4. Desde el panel, el administrador crea sus cajas, empleados y productos.

## Documentación y decisiones

Las decisiones de diseño, con su justificación y las alternativas descartadas, están en `docs/bitacoras/` (archivos Word numerados). Quien se incorpore al proyecto, persona o agente de IA, debería leerlas en orden antes de modificar algo: **el código refleja esas decisiones**.

## Antes de publicar

- Restringir la clave de API de la app web en Google Cloud.
- Activar la política de borrado automático (TTL) de `actividad`, campo `expiraEn`, en la consola de Firebase.
- Configurar copias de seguridad de Firestore.
- Ejecutar `npm audit --omit=dev` y actualizar Firebase si hay correcciones.
- Decidir el ID del proyecto de Firebase (no se puede cambiar) o usar un dominio propio.
- Comprobar la disponibilidad del nombre y la marca.

Compilar y publicar (cuando corresponda):

```bash
npm run build
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

## Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| `ECONNREFUSED 127.0.0.1:9099` al ejecutar `npm run seed` | Los emuladores no están encendidos: ejecuta primero `npm run emulators`. |
| Pantalla en blanco al abrir la aplicación | Revisa `.env.local` (solo `NOMBRE=valor`, sin comillas ni código JavaScript) y reinicia `npm run dev`. |
| `"vitest" no se reconoce` o `Cannot find package 'firebase-admin'` | Faltan dependencias de desarrollo: `npm install -D vitest @firebase/rules-unit-testing firebase-admin`. |
| `Invalid project id` con `firebase use` | El ID del proyecto en `.firebaserc` debe ir en minúsculas. |
| Muchas líneas `PERMISSION_DENIED` al correr `test:rules` | Es normal: cada prueba de "no debe poder" provoca un rechazo a propósito. Lo importante es el resumen final. |
| `npm audit` reporta `@grpc/grpc-js` | Viene del SDK de Firebase y no se incluye en lo que se publica; se revisa antes de cada publicación. No usar `npm audit fix --force`. |

## Convenciones

- Mensajes de commit en español, breves y en presente: `feat: …`, `fix: …`, `docs: …`, `chore: …`.
- Una rama por etapa de trabajo (`feature/…`) y `main` siempre funcionando.
- Cada decisión nueva se registra en una bitácora.

## Licencia

Todos los derechos reservados. Software propietario en desarrollo; no se concede licencia de uso ni de distribución.
