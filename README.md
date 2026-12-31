# Electro Shop · escaparate de electrónica

La corrección logística CP-015 vincula cada tarifa con una huella del origen y exige recotizar pedidos anteriores o tarifas con origen cambiado. La actualización manual y el worker comparten un lease y la pausa indicada por el proveedor. Para verificarlo desde `web/`, ejecuta `npm.cmd test` y `node scripts/test-commercial-migrations.mjs --isolated-qa` con el proyecto Supabase de QA local iniciado.

CP-007 prepara el escaparate comercial de Electro Shop. Incluye catálogo de referencia, ficha por SKU, carrito lateral, checkout simulado y administración mediante Supabase Auth. El checkout no cobra, genera pedidos reales ni guarda datos de entrega. CP-006 conserva la evidencia del MVP aceptado y publicado. [Checkpoint CP-007](docs/CP007_CHECKPOINT.md) · [Historial CP-006](docs/CP006_CHECKPOINT.md)

Para probar CP-007, inicia el sitio en modo `demo` desde `web/`. Abre Inicio, elige una categoría, cambia el orden del catálogo y abre una ficha. Agrega una pieza, ajusta la cantidad en el panel lateral y usa Escape para cerrarlo y regresar al control anterior. Abre el carrito completo y completa la simulación con datos de ejemplo. [Guía de reproducción](docs/CP007_CHECKPOINT.md) · [Entrega final y capturas](docs/CP007_HANDOFF.md)

CP-008 agrega ficha comercial, temas claro/oscuro/sistema y administración de fotografías en la rama local. Para el catálogo Supabase, usa un stack desechable con la migración CP-008 aplicada. Para probar la Function sin Cloudinary, ejecuta las pruebas de medios con transporte simulado. [Handoff y comandos](docs/CP008_HANDOFF.md) · [Configuración externa](docs/CP008_EXTERNAL_SETUP.md)

Los colores salen de tokens en `web/src/styles/global.css`: interfaz (`--accent`, `--surface`, `--hover`…), placa de la portada (`--pcb-*`) e ilustraciones (`--art-*`), con valores para claro y oscuro. No escribas hexadecimales en componentes. Para probarlos, cambia el tema en el encabezado y revisa inicio, catálogo, ficha y carrito.

CP-009 incorpora pedidos privados, reserva transaccional e inventario verificable con Functions locales. El checkout conserva la simulación por defecto. [Arquitectura y pruebas](docs/CP009_HANDOFF.md)

CP-010 agrega checkout invitado, pago alojado y seguimiento privado mediante enlace. La simulación se conserva sin habilitación comercial del servidor. Desde `web/`, ejecuta `node scripts/test-checkout-browser.mjs` para probar el flujo con Supabase local y un proveedor simulado. [Entrega](docs/CP010_HANDOFF.md) · [Configuración de Mercado Pago](docs/CP010_MERCADOPAGO_SETUP.md)

CP-011 agrega a `/admin` resumen, inventario físico, pedidos, pagos y clientes. La preparación exige pago verificado y termina en listo para despacho. Para repetir el recorrido local con datos sintéticos, aplica las migraciones al Supabase local y ejecuta `node scripts/test-checkout-browser.mjs --admin` desde `web/`. [Entrega CP-011](docs/CP011_HANDOFF.md) · [Continuidad comercial](docs/CP011_COMMERCIAL_CHECKPOINT.md) · [Configuración externa](docs/COMMERCIAL_EXTERNAL_SETUP.md)

CP-012 agrega entrega manual, recolección, paquetería, guías privadas y consulta de seguimiento. La paquetería conserva su activación independiente. El checkout DEMO funciona sin credenciales. El flujo sintético usa `node scripts/test-checkout-browser.mjs --admin --shipping` desde `web/` con un Supabase desechable. [Reproducción de pruebas](docs/CP012_HANDOFF.md) · [Configuración de Skydropx](docs/CP012_SHIPPING_SETUP.md)

CP-013 registra notificaciones transaccionales a partir de movimientos verificados, con correo principal y WhatsApp opcional por consentimiento. El worker y los proveedores están apagados por defecto. Usa `node scripts/test-checkout-browser.mjs --admin --shipping --notifications` para repetir la prueba local sin mensajes externos. [Pruebas y arquitectura](docs/CP013_HANDOFF.md) · [Variables y recuperación](docs/CP013_NOTIFICATION_SETUP.md)

CP-014 agrega fichas estáticas elegibles para búsqueda, siete páginas de políticas, recibos versionados en checkout y solicitudes de privacidad en Lanzamiento. Usa `node scripts/test-launch-build.mjs` para validar DEMO, staging y publicación sintética, y agrega `--launch` al runner comercial para probar las políticas durante una compra simulada. [`web/.env.electroshop.example`](web/.env.electroshop.example) consolida la configuración. [Guía de variables](docs/ELECTROSHOP_ENVIRONMENT_SETUP.md) · [Entrega integrada](docs/CP012_014_FINAL_HANDOFF.md)

La revisión R-03–R-08 agrega archivado de intentos rechazados, cotización de varios artículos, recuperación privada por correo, consulta de envíos y rebuild protegido, además de la huella de documentos en checkout. Desde `web/`, ejecuta `node scripts/test-commercial-migrations.mjs` y `node scripts/test-checkout-browser.mjs --admin --shipping --notifications --launch --corrections --no-screenshots` con los proyectos locales descritos en la entrega. El recorrido de correo usa una entrega simulada en memoria. [Pruebas y operación](docs/CP012_014_REVIEW_CORRECTIONS.md) · [Matriz](docs/CP012_014_ACCEPTANCE_MATRIX.md)

La corrección de revisión de CP-009 a CP-011 añade comprobación de la preferencia y orden comercial, incidencias conciliables, límites consistentes de dirección y un enlace de seguimiento antes de ir al proveedor. [Handoff de correcciones](docs/CP011_CORRECTIONS_HANDOFF.md)

La revisión consolidada CP-008–011 protege el vínculo del pago y su orden mercantil antes del primer asiento. Los retornos tardíos requieren coincidencia con la preferencia o referencia del pago iniciado en esa pestaña. Si no hay coincidencia, el comprador puede recuperar su pedido con el enlace privado. Desde `web/`, ejecuta `node scripts/test-commercial-migrations.mjs` con Docker y Supabase locales para reproducir la migración limpia, la actualización con datos y la carrera de pagos en bases desechables. [Handoff](docs/CP011_FINAL_REVIEW_HANDOFF.md) · [Matriz](docs/CP008_011_ACCEPTANCE_MATRIX.md) · [Checklist externo](docs/COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST.md)

Para preparar staging, usa la guía del propietario. Checkout Pro acepta el formato documentado para el vendedor de prueba y conserva las comprobaciones de vendedor, entorno y destino sandbox. [Acciones del propietario](docs/ELECTROSHOP_OWNER_ACTIONS.md)

## Ejecutar en Windows / VS Code

Requisitos: Node >=22.23.4 (verificado con 24.6.0), npm y Git. Abre la raíz del repositorio en VS Code:

```powershell
cd web
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1
```

Abre http://127.0.0.1:4321. `npm.cmd` evita el bloqueo de npm.ps1 sin cambiar la política de PowerShell. En otras terminales puedes usar npm. Para reproducir exactamente el lockfile usa `npm.cmd ci`. Para revisar salida estática usa `npm.cmd run build` y `npm.cmd run preview -- --host 127.0.0.1`.

## Prueba visual

| Ruta | Comprobar |
| --- | --- |
| `/` | Buscador, categorías y cuatro destacados con enlaces funcionales |
| `/catalogo` | 420 productos de referencia, búsqueda, categoría, tipo, precio, favoritos, vista de lista, disponibilidad, orden, filtros aplicados y restablecimiento |
| `/catalogo?q=placa+desarrollo` | Placas, con Nova al inicio: palabras separadas, en cualquier orden |
| `/catalogo?tipo=sensores&vista=lista` | 30 sensores en vista de lista |
| `/calculadoras` | Resistencia para un LED y código de colores, con enlace a la ficha del valor |
| `/catalogo?categoria=componentes&disponibles=1&orden=price-asc` | 198 productos; al abrir uno y volver se conservan filtros y orden |
| `/catalogo?q=es-d001` | Un resultado sin distinguir mayúsculas |
| `/catalogo?categoria=energia` | 55 productos de Energía |
| `/producto?sku=ES-D001` | Descripción, precio MXN, SKU, 8 unidades demo, cantidad |
| `/producto?sku=ES-C003` | Sin stock demo, cantidad deshabilitada |
| `/producto?sku=INVALIDO` | Producto no encontrado y enlace para volver |
| `/carrito` | Copiar la lista o descargarla en CSV, cantidades por SKU, disponibilidad, subtotal MXN y acceso a la simulación |
| `/checkout` | Revisión, entrega simulada y confirmación temporal |
| `/acerca` | Alcance y límites |
| `/no-existe` | Página 404 |

Prueba a 360, 390, 768, 1024 y 1440 px. Usa Tab para saltar al contenido y Enter para buscar. En móvil, abre los filtros mediante su control. Escribe `inexistente` para ver cero resultados y limpia filtros. Recarga una ficha para comprobar el SKU. Los filtros y el orden se guardan en la URL. En `/catalogo`, el buscador del encabezado filtra mientras escribes.

## Calidad y evidencia

Desde web:

```powershell
npm.cmd run check
npm.cmd run lint
npm.cmd run test
npm.cmd run build
npm.cmd run smoke
npm.cmd audit --json
npm.cmd run seed:check
npm.cmd run test:db
```

Vitest prueba integridad del dataset, centavos, SKU, búsqueda normalizada, filtros combinados, carga, vacío, error/reintento y fichas. Testing Library comprueba interacción. Axe en jsdom valida reglas de accesibilidad salvo contraste, que requiere layout real.

El smoke usa Playwright Core y **Microsoft Edge instalado**. Ejecuta primero el build. Inicia un servidor estático en 127.0.0.1:4322, comprueba las cinco resoluciones, ejecuta axe y recorre catálogo, panel del carrito y confirmación simulada. Sin `--no-screenshots`, guarda capturas a 360 y 1440 px bajo `docs/evidencia/CP-007/`. Las pruebas unitarias no requieren navegador.

Resultados auténticos e incidencias: [docs/ESTADO.md](docs/ESTADO.md). Las pruebas automáticas no sustituyen revisión humana con teclado y lector de pantalla. `test:db` es independiente de los tests frontend: requiere Supabase CLI y Docker locales; si faltan informa BLOCKED_EXTERNAL, nunca PASS. Validación local 2026-11-06: 53/53 SQL/RLS sin fallos/omisiones, REST anon 7/7, seed repetido dos veces con datos/UUIDs idénticos. Frontend: check/lint/31 tests/seed:check/build PASS. No confundir mocks HTTP con autorización real; no se aplicó SQL remoto ni se aprobó automáticamente CP-003A.

## Archivos y decisiones

- `web/src/pages/`: Astro estático; inicio, catálogo, producto por query SKU, acerca y 404.
- `web/src/layouts/Layout.astro`: HTML en español, metadatos, header con buscador GET, navegación, skip link y footer.
- `web/src/components/`: catálogo/detalle React hidratados, tarjetas e ilustraciones reutilizables; destacados del inicio renderizados estáticamente.
- `web/src/data/catalog.ts`, `catalog-extra.ts` y `catalog-series.ts`: contrato tipado, 420 productos, cuatro categorías, 20 tipos, precios enteros en centavos y adaptador local pequeño `loadProducts`.
- `web/src/data/catalog-cache.ts`: en modo `supabase`, la portada, el catálogo, la ficha y las sugerencias reutilizan el catálogo hasta cinco minutos en la misma pestaña (`sessionStorage`). Carrito y checkout siempre consultan de nuevo; recargar la página o salir del panel también. Los productos propios aparecen antes que las fichas de referencia.
- `web/src/styles/global.css`: Tailwind compilado mediante Vite y estilos originales responsive; sin CDN, fuentes ni imágenes remotas.
- `web/scripts/smoke.mjs`: navegador y evidencia reproducible.
- `web/*config*`, `web/package.json`, `web/package-lock.json`: configuración y dependencias reproducibles. Testing Library, jsdom, axe y Playwright Core se usan solo para verificación.

En la entrega histórica CP-002, el carrito estaba deshabilitado. CP-005 agrega el flujo funcional descrito abajo. Se conservan el wordmark temporal y las ilustraciones SVG propias. Las 420 fichas de referencia tienen un dibujo cada una; en las series, el dibujo es genérico por familia y muestra el valor o modelo; los demás SKU sin fotografía usan el de su categoría (`ProductArt.tsx` y `product-drawings.tsx`).

La ficha estática genérica resuelve el SKU al hidratar: requiere JavaScript y ofrece aviso si está desactivado. Actualiza el título en navegador; metadatos sociales genéricos, sin URL canónica hasta disponer de dominio autorizado. Catálogo con carga, vacío y error/reintento sin retrasos artificiales.

## Revisión histórica de CP-002

[PROJECT.md](PROJECT.md) es la especificación vigente. Lee también [AGENTS.md](AGENTS.md), [docs/CODEX_START.md](docs/CODEX_START.md) y [REQUISITOS_EXTERNOS.md](REQUISITOS_EXTERNOS.md). CP-001 queda intacto; su mención de preview no autoriza despliegue en CP-002.

Rama `cp-002-foundation`, repositorio `andsanchez037/electroshop`. Por autorización del usuario se prepara un commit documental y el push de esta rama para revisión: https://github.com/andsanchez037/electroshop/tree/cp-002-foundation. El resultado del envío se informa al terminar la operación; no equivale a aprobación del checkpoint ni a despliegue del sitio.

`AGENTS.md`, los documentos de `docs/`, los antecedentes CP-001 y `.env.example` con placeholders se incorporan a la entrega versionada. El informe `REVIEW_CP002.md` conserva la auditoría del commit de implementación `bd6574b`; el ZIP local de aquella entrega se excluye de Git y no representa commits posteriores. CP-003A está autorizado solo como fundación; aplicar SQL remoto o comenzar CP-004 requiere autorización posterior.

## CP-003A — registro histórico de base SQL y origen del catálogo

CP-002 ya fue integrado en main. Esta fase se desarrolla en `cp-003-supabase` desde el main actualizado; no autoriza ejecutar SQL remoto ni avanzar a CP-004. La guía de seguridad, matriz de permisos, procedimiento futuro de alta manual y reproducción de tests están en [supabase/README.md](supabase/README.md). El handoff está en [docs/CP003A_HANDOFF.md](docs/CP003A_HANDOFF.md).

- `supabase/migrations/20261026000100_catalog_security.sql`: tablas categories/products/admin_users, constraints, grants mínimos y RLS; helper sin parámetros en esquema privado, search_path vacío y membresía verificada en PostgreSQL. No crea usuarios.
- `supabase/seed.sql`: cuatro categorías y 16 productos CP-002; upsert reproducible. `npm.cmd run seed:generate` lo regenera; `seed:check` detecta divergencias. El seed sobrescribe los datos demo de los mismos SKU, sin borrar filas extra; solo aplicar en contexto demo revisado.
- `supabase/cargar_catalogo.sql`: agrega los 404 productos de referencia nuevos sin modificar filas existentes; es la opción para una base con datos. `supabase/revertir_catalogo.sql` quita solo las filas agregadas que nadie ha editado. Ambos se generan junto con el seed.
- `supabase/tests/database/catalog_rls.test.sql`: 53/53 pgTAP locales ejecutados para anon/usuario normal/admin; también autoasignación, metadata falsificada, revocación, grants y constraints. Plan explícito y runner que rechaza suites incompletas, SKIP y TODO.
- `web/src/data/catalog-source.ts`: adaptador tipado compatible con `loadProducts(): Promise<readonly Product[]>`; REST Supabase mediante fetch nativo, sin SDK/dependencias nuevas. Selección de columnas, paginación por Content-Range/count exacto, validación de datos y errores sin detalles sensibles. Catálogo y ficha usan el mismo origen.
- `web/scripts/public-env.mjs` y `astro.config.mjs`: validación de variables públicas antes del bundle y al elegir adaptador. No imprime claves ni URLs.

Para la demo local **no necesitas credenciales**. Se usa `PUBLIC_CATALOG_MODE=demo` por defecto; disponer de URL/key no activa Supabase automáticamente. Puedes copiar `web/.env.example` a `web/.env.local` si todavía no existe; no sobrescribas tu archivo local ni compartas su contenido. Esta entrega no modifica el .env.local existente.

Tras revisión de seguridad y autorización de la integración, el operador podrá seleccionar explícitamente `PUBLIC_CATALOG_MODE=supabase` junto con `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Solo acepta `sb_publishable_...`; rechaza secret/service_role/JWT legacy y PUBLIC_* no previstas antes de compilar. HTTPS obligatorio salvo localhost. Las claves públicas solo son seguras con grants/RLS correctos; nunca usar credenciales elevadas en PUBLIC_*. Las variables se incorporan al bundle estático: reiniciar dev/reconstruir después de cambiarlas.

**En modo Supabase no hay fallback:** error HTTP/red/timeout, esquema inválido o paginación inconsistente rechazan la lectura y activan error/reintento en la UI; cero filas devuelve vacío real; una ficha sin coincidencia muestra no encontrado. El modo demo se elige al configurar, nunca al fallar una llamada. No se consultó la API real durante esta tarea: pruebas de transporte inyectadas y UI en demo.

Límites CP-003A: el inicio/destacados y la taxonomía visual siguen estáticos con los datos DEMO aprobados. El adaptador admite las cuatro categorías actuales; una categoría desconocida provoca error de contrato, no sustitución. No hay Auth/CRUD de interfaz ni escrituras cliente. La integración remota y la verificación de su gateway siguen pendientes. Los tests frontend fijan modo demo para aislar credenciales locales; las pruebas específicas del adaptador usan respuestas simuladas explícitas.

Reproducción de seguridad exclusivamente local (CLI 3.0.0 probada, Docker Linux): en una copia desechable ejecutar `supabase start` y `supabase db reset --yes` (local por defecto; borra la base local), luego desde `web/` ejecutar `npm.cmd run test:db`, `node scripts/validate-db-local.mjs` y `npm.cmd run test:db` otra vez. CLI 2 usa `db reset --local`; el runner selecciona el argumento compatible para test. No añadir opciones remotas ni mostrar salida completa de start/status. El script REST/seed usa credenciales locales solo en memoria y verifica que no queden usuarios/admins de prueba. Detalles: [supabase/README.md](supabase/README.md).

## CP-003B — registro histórico de la aprobación del catálogo remoto

El orquestador aprobó la integración CP-003B: 4 categorías/16 productos/0 administradores, comparación exacta del seed, seguridad remota inspeccionada en lectura y frontend local validado en Edge. Búsqueda, filtros, precios, 16 fichas y stock (3 agotados/13 disponibles) pasan; sin fallback ni errores normales. Check/lint/31 tests/build PASS. No se necesitaron cambios de código: la implementación ya está en main. Ver [handoff CP-003B](docs/CP003B_HANDOFF.md) para evidencia, límites, cierre documental y configuración Netlify requerida.

Localmente se activó únicamente PUBLIC_CATALOG_MODE=supabase en web/.env.local ignorado. No se suben entornos ni claves. Producción Netlify, aún sin configurar/publicar desde esta tarea, requiere exactamente PUBLIC_CATALOG_MODE, PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_PUBLISHABLE_KEY en scope Builds/contexto Production; valores URL/key omitidos. Base web, comando npm run build y publish dist relativo a base. Las variables PUBLIC_* quedan en el bundle estático y requieren un build/deploy nuevo autorizado. No usar credenciales elevadas ni extender automáticamente valores productivos a previews. Ajustes reales del sitio UNKNOWN por falta de acceso Netlify. CP-004 no autorizado.

## CP-004 — login y administración

Implementación y evidencia en [docs/CP004_HANDOFF.md](docs/CP004_HANDOFF.md). `/admin` usa Supabase Auth real, verificación de membresía en PostgreSQL y CRUD de productos bajo RLS. El SDK mantiene Auth en memoria sin canal de eventos entre pestañas. La aplicación recupera la sesión al recargar con `sessionStorage` y Web Locks cuando están disponibles. Las copias se descartan si el documento original conserva el bloqueo. Una copia restaurada sin ese documento puede ser indistinguible de una recarga. Renovar el token conserva los borradores de la misma identidad. El catálogo público conserva su adaptador anónimo.

El panel depende de `20261107000100_admin_access_probe.sql`. Según la evidencia aportada por el usuario, la migración está aplicada en producción y el acceso de administrador funciona. Ante ausencia o error de la RPC, el panel permanece cerrado. Ejecuta los runners con una base local desechable.

Comandos desde web: `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check`, `npm.cmd run build`. Para DB local desechable ya iniciada/migrada, `npm.cmd run test:db` exige 53+16 aserciones completas; `npm.cmd run test:admin:local` ensaya Auth/CRUD en localhost con identidades efímeras y limpieza. Requiere Edge, CLI/Docker en PATH y ningún otro Astro dev activo para este proyecto. Instrucciones y límites en el handoff; no aplicar esos fixtures al proyecto remoto.

Para repetir la prueba de dos pestañas en Edge, ejecutar `npm.cmd run test:admin:browser` desde `web` con el puerto local 4324 libre. Usa el SDK real y respuestas sintéticas interceptadas. La integración con GoTrue, PostgreSQL y REST se verifica por separado con los comandos locales del handoff.

No se necesitan variables nuevas: solo las tres PUBLIC_* existentes. Mantener .env.local ignorado; nunca copiar claves/tokens a Git. Auditoría productiva histórica: 0 vulnerabilidades; auditoría completa histórica: 10 moderadas preexistentes en tooling de lint, pendientes de mantenimiento separado.

## CP-005 — carrito y pedido DEMO

CP-005 recibió aprobación técnica local el 21 de noviembre de 2026 sobre `d0aeb99efd964775fe59164f7416d378ba24b01a`. Se integró en `main` mediante `33b452a` y el usuario confirmó el recorrido de carrito y checkout DEMO en producción. [Checkpoint histórico de CP-005](docs/CP005_CHECKPOINT.md)

Agrega productos desde el catálogo o la ficha. El contador del encabezado enlaza a `/carrito`, donde puedes revisar cantidades y existencias, quitar líneas o vaciar la selección con confirmación. El navegador guarda únicamente SKU y cantidad. Si el catálogo cambia, ajusta o retira las piezas afectadas. Una falla de catálogo conserva lo seleccionado y permite reintentar.

En `/checkout`, elige recoger en tienda sin cargo o envío estándar simulado de $99.00 MXN. Usa datos ficticios. El formulario y el comprobante temporal viven en memoria. Confirma el pedido DEMO después de revisar el total. Antes de confirmar se consulta de nuevo el catálogo. Si cambió el precio o bajó el stock, el flujo pide una nueva revisión. Al completar se vacía el carrito. La referencia DEMO se genera en el navegador y desaparece al recargar.

Para repetir el recorrido a 360 y 1440 px, ejecuta `npm.cmd run build` y `npm.cmd run smoke` desde `web` en una copia de prueba sin credenciales reales. Para Supabase, construye esa copia con los valores públicos del stack desechable en loopback y ejecuta `npm.cmd run smoke -- --supabase-local`. El detalle y los resultados están en el handoff. [CP005_HANDOFF.md](docs/CP005_HANDOFF.md)

## Pedidos por WhatsApp

Con `PUBLIC_ORDERS_WHATSAPP` definido (52 y 10 dígitos, en `netlify.toml`), `/checkout` pide nombre, método de entrega, código postal y ciudad, y abre WhatsApp con productos, subtotal y folio ya escritos. El envío y el pago se acuerdan en la conversación. El cliente debe tocar enviar. El carrito se conserva hasta que lo vacíe.

El sitio no cobra, no aparta inventario y no registra estos pedidos en administración. Confirma precio y existencias antes de cobrar, porque el cliente puede editar el mensaje. Sin la variable, el checkout vuelve a la simulación. Si se habilita el checkout comercial, ese flujo tiene prioridad.

Para probarlo desde `web`, agrega `PUBLIC_ORDERS_WHATSAPP` a `.env`, ejecuta `npm.cmd run dev`, agrega un producto y continúa con el pedido. Los builds locales sin la variable y el smoke conservan el recorrido DEMO.

### Registro y aviso por Telegram

Con Telegram configurado, el checkout también pide teléfono, registra el pedido en Supabase y avisa al titular. Está apagado hasta completar la [guía de activación](docs/PEDIDOS_TELEGRAM_SETUP.md).

## Políticas y aviso de privacidad

Los siete borradores están en `web/src/data/policy-drafts.ts` y se ven en `/privacidad/`, `/terminos/`, `/envios/`, `/devoluciones/`, `/cancelaciones/`, `/garantias/` y `/contacto/`. Siguen sin aprobar. Decisiones, datos faltantes y fuentes: [docs/POLITICAS_REVISION.md](docs/POLITICAS_REVISION.md). Para probarlos: `npm run dev` en `web/` y abre esas rutas.

## CP-006 — aceptación y reproducción local

Netlify publicó `main` en `b3d2ded` en 12 segundos y mantiene la publicación automática habilitada, según la evidencia presentada para el cierre. El usuario confirmó el funcionamiento en producción del catálogo, las fichas, el carrito, el checkout DEMO y el acceso de administrador. Para la revisión de demo, abre el sitio, recarga una ficha por SKU, agrega un producto, revisa el carrito y completa el checkout con datos ficticios. El ingreso a `/admin` requiere una cuenta autorizada. [Sitio publicado](https://electroshopmzt.netlify.app/) · [Evidencia y límites de verificación](docs/CP006_CHECKPOINT.md)

Usa Node 24 y ejecuta desde `web` en PowerShell. Instala con `npm.cmd ci` si la copia carece de dependencias. Trabaja en una copia de prueba sin un `.env.local` que apunte a producción. En modo DEMO basta con seleccionar ese modo.

```powershell
$env:PUBLIC_CATALOG_MODE = 'demo'
npm.cmd run check
npm.cmd run lint
npm.cmd test
npm.cmd run seed:check
npm.cmd run build
npm.cmd run smoke -- --no-screenshots
```

El smoke ejecuta Edge sobre `web/dist` en el puerto local 4322. `--no-screenshots` conserva las capturas históricas. Para revisar manualmente el build, usa `npm.cmd run preview -- --host 127.0.0.1` y abre la URL local indicada. Recarga las rutas desde su URL directa, incluida la ficha con `?sku=ES-D001`.

Para probar Supabase real, usa un stack desechable en loopback con ambas migraciones aplicadas. Configura `PUBLIC_CATALOG_MODE=supabase`, `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY` en el proceso local o en `.env.local` ignorado. La clave debe corresponder al proyecto local de prueba. Construye de nuevo y ejecuta `npm.cmd run smoke -- --supabase-local --no-screenshots`. Para comprobar el admin, usa los runners indicados en el handoff.

El `netlify.toml` raíz fija base `web`, `npm run build`, salida `dist` relativa a la base y Node 24. El handoff conserva los resultados de la validación local original. El checkpoint de continuidad registra las pruebas del cierre documental. [Checklist de release](docs/CP006_RELEASE_CHECKLIST.md) · [Handoff CP-006](docs/CP006_HANDOFF.md) · [Checkpoint CP-006](docs/CP006_CHECKPOINT.md)
