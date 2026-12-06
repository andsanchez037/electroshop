# Electro Shop · correcciones de revisión de CP-009 a CP-011

Base local `eb6f457e178f82bb20baae90b30b88af5e1e33d7`, sobre CP-010 `22531d3ccb409090ccd23f1ce4437540297415a4`, CP-009 `89bdb2553f142f19fe24c157b9115f623bafe56b` y CP-008 `cbaf90b7c7bac99b166134ae85824bdb7634bc6a`. Entrega de un commit adicional en `cp-011-commercial-admin`. El parche `CP011_CORRECTIONS_REVIEW.patch` corresponde al diff desde la base indicada.

## Hallazgos y cambios

| Hallazgo | Corrección |
| --- | --- |
| Vínculo del pago con la preferencia | `mercado-pago.ts` usa `GET /v1/payments/{id}` y una segunda lectura autenticada de `GET /merchant_orders/{id}`. Exige el ID de la orden comercial esperado, su vendedor y la presencia del ID exacto del pago en `payments`. PostgreSQL verifica que la preferencia del resultado coincida con la preferencia guardada del pedido y que coincidan ambas referencias externas, importe, moneda y entorno. Guarda el ID de la orden comercial asociado al pago válido y detecta cambios posteriores. |
| Incidencias duraderas | El webhook firmado y la conciliación administrativa comparten la verificación. Se registra el evento y una incidencia privada con código limitado, ID de pago y hora, vinculada por una preferencia guardada o por un pago ya conocido del ledger. Una referencia externa aislada es insuficiente para atribuir una incidencia. Una discrepancia no cambia el pago ni las unidades físicas o reservadas. Las incidencias abiertas bloquean reintentos de checkout y transiciones de preparación. Una nueva observación verificada del mismo pago puede resolverlas sin asignar inventario por segunda vez. El administrador puede localizar incidencias desde Pagos o el detalle y volver a consultar al proveedor por ID. |
| Límites de dirección | Los límites efectivos en React, Functions y PostgreSQL son 120 caracteres para calle, 20 para exterior, 20 para interior y 200 para instrucciones. Interior e instrucciones siguen siendo opcionales. La validación usa caracteres Unicode después de recortar espacios en el cliente y servidor. Los límites existentes de PostgreSQL siguen vigentes. |
| Recuperación de seguimiento | Tras reservar la orden, el checkout muestra el enlace privado y una opción de copia antes de abrir el proveedor. Si falla el portapapeles ofrece el enlace seleccionable. El botón revalida el mismo intento en el servidor antes de abrir la preferencia. El token solo viaja en el fragmento del enlace o en un POST al sitio. El cliente retira el fragmento tras comprobar que se guardó en la sesión. Con almacenamiento bloqueado, el enlace pegado conserva el fragmento para seguir funcionando al recargar. |
| Índices duplicados | La migración aditiva conserva `order_contact_email`, retira su duplicado y reemplaza los dos índices telefónicos equivalentes por un índice de expresión sobre el número normalizado para la búsqueda exacta que admite el signo + opcional. |

La migración `20261201145926_commercial_review_corrections.sql` agrega el vínculo de orden comercial, la tabla privada de incidencias, el acceso administrativo y el bloqueo de acciones ante incidencias abiertas. La base conserva las migraciones previas. El webhook reconoce una incidencia después de confirmarla en PostgreSQL. Si un pago carece de evidencia suficiente para relacionarlo con un pedido, responde con error reintentable y no crea una incidencia atribuida por suposiciones. Un cliente no autenticado no puede crear ni consultar incidencias.

## Contrato externo y recuperación

En el SDK oficial de Mercado Pago `PaymentResponse.order.id` es opcional. Si falta, la integración busca candidatos por referencia externa y usa un resultado único únicamente para obtener la orden comercial canónica. La coincidencia exacta exige que esa orden incluya el pago y la preferencia guardada. Si hay varios resultados, falta evidencia de pertenencia, la cuenta no coincide o la API no está disponible, el pago queda sin confirmar. La disponibilidad de esos campos, sus permisos y los tiempos de webhook en la cuenta mexicana siguen **BLOCKED_EXTERNAL** hasta una prueba autorizada. Los dobles de transporte de la suite prueban el comportamiento de la aplicación con esos campos. [API de pagos](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/get-payment/get) · [SDK oficial](https://github.com/mercadopago/sdk-nodejs/blob/master/src/clients/payment/commonTypes.ts) · [Consulta de orden comercial](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/merchant-orders/get-merchant-order/get) · [Búsqueda de órdenes comerciales](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro/merchant_orders/search-merchant-order/get)

El retorno del proveedor no contiene el token, ni confirma un pago por sus parámetros. Si el visitante pierde el almacenamiento de sesión, debe abrir el enlace guardado para recuperar el pedido. Solo se vacía automáticamente el carrito si el navegador conserva la selección asociada al mismo token y el pago está verificado. El hash del token permanece en la base. Se mantienen no-referrer, no-store para el seguimiento y el alcance mínimo de su respuesta.

## Reproducción local

Desde `web/`, ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check`, `npm.cmd run build`, `npm.cmd run smoke -- --no-screenshots` y las auditorías npm completa y sin dependencias de desarrollo. Con el stack Supabase de loopback y las migraciones aplicadas, ejecuta `npm.cmd run test:db`, `node scripts/test-commerce-concurrency.mjs`, `node scripts/test-checkout-browser.mjs --admin --no-screenshots` y `npm.cmd run test:admin:local`. Los runners comerciales usan fixtures y proveedores simulados. Las capturas preexistentes se conservan.

## Evidencia local del 1 de diciembre de 2026

- Pasaron check, lint, 151 Vitest, seed de 16 referencias y build estático. Las auditorías npm completa y de producción devolvieron cero vulnerabilidades.
- Pasaron 252 pgTAP en seis suites, con 47 aserciones de correcciones. Se comprobó que las discrepancias con vínculo verificable son duraderas, que jamás asignan inventario y que la conciliación válida puede cerrar la incidencia. La carrera de PostgreSQL confirmó una sola reserva para la última unidad.
- Cuatro recorridos comerciales en Edge con axe verificaron límites de dirección, enlace antes del proveedor, fallback de portapapeles, retorno, recuperación sin sesión, cambio de fragmento en la misma página, recarga, pestañas separadas y reintentos sin duplicar la preferencia. La vista de pagos mostró una discrepancia de importe y se verificó su resolución en administración con proveedor simulado.
- Pasaron el smoke DEMO en cinco anchos, sincronización de carrito y la regresión de catálogo, autenticación, revocación y medios con Supabase local y Cloudinary simulado. Los fixtures se retiraron y se conservaron los parches y capturas anteriores.

## Archivos de la corrección

- `README.md`
- `docs/COMMERCIAL_EXTERNAL_SETUP.md`
- `docs/CP011_COMMERCIAL_CHECKPOINT.md`
- `docs/CP011_CORRECTIONS_HANDOFF.md`
- `docs/ESTADO.md`
- `supabase/migrations/20261201145926_commercial_review_corrections.sql`
- `supabase/tests/database/commercial_admin.test.sql`
- `supabase/tests/database/commercial_corrections.test.sql`
- `web/netlify/lib/checkout-pro.ts`
- `web/netlify/lib/commerce.ts`
- `web/netlify/lib/commercial-admin.ts`
- `web/netlify/lib/mercado-pago.ts`
- `web/scripts/test-checkout-browser.mjs`
- `web/scripts/test-db.mjs`
- `web/src/checkout-address.test.ts`
- `web/src/checkout-pro.test.ts`
- `web/src/commercial-admin.test.ts`
- `web/src/components/admin/CommercialCommon.tsx`
- `web/src/components/admin/CommercialOrderDetail.tsx`
- `web/src/components/admin/CommercialWorkspace.tsx`
- `web/src/components/admin/PaymentExceptions.tsx`
- `web/src/components/cart/GuestCheckout.tsx`
- `web/src/components/cart/OrderTracking.tsx`
- `web/src/data/admin-commerce.ts`
- `web/src/data/admin-source.ts`
- `web/src/data/checkout-address.ts`
- `web/src/data/checkout-client.ts`
- `web/src/layouts/Layout.astro`
- `web/src/styles/shopping.css`
