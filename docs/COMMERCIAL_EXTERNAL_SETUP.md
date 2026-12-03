# Preparación externa de la tienda comercial

Este documento acompaña a CP-009, CP-010 y CP-011. El estado predeterminado del checkout es DEMO. El recorrido con importes reales comienza únicamente cuando el operador aprueba por separado el lanzamiento y configura los servicios en un entorno autorizado.

## Componentes y orden de migraciones

Astro estático sirve catálogo, carrito, checkout, estado privado y administración React. Supabase Auth establece la identidad de administrador. Las Functions verifican la identidad con Auth y PostgreSQL verifica la membresía para cada acción administrativa. Cada operación de compra consulta las fichas verificadas y el inventario privado. Mercado Pago aloja el formulario de pago. El webhook y la conciliación consultan el pago directamente al proveedor antes de registrarlo. Cloudinary continúa como proveedor de fotografías de CP-008.

Aplica primero las migraciones de catálogo, RLS y Auth previas. Aplica después los siguientes archivos en su orden de versión.

| CP | Versiones nuevas |
| --- | --- |
| CP-008 | `20261201053814_commercial_catalog.sql` |
| CP-009 | `20261201060824_commercial_orders.sql`, `20261201061520_commercial_reservation_batches.sql`, `20261201061731_commercial_inventory_audit_idempotency.sql` |
| CP-010 | `20261201062131_checkout_pro_attempts.sql` |
| CP-011 | `20261201063708_commercial_administration.sql` |
| Revisión CP-009–011 | `20261201145926_commercial_review_corrections.sql` |
| Seguimiento final CP-011 | `20261202051439_checkout_payment_association_guard.sql` |
| Revisión consolidada CP-008–011 | `20261202055758_checkout_exception_merchant_guard.sql` |

| Function | Frontera |
| --- | --- |
| `catalog-media` | Gestión administrativa de fotos. Cloudinary y prueba de capacidades heredadas de CP-008. |
| `commercial-checkout` | Sonda de activación, disponibilidad, cotización y seguimiento invitado por token. |
| `crear-pago` | Reserva y único intento inicial de creación de preferencia. |
| `webhook-mp` | Firma, recuperación independiente de pago y aplicación durable. |
| `commercial-stock` | Ajuste de inventario bajo sesión y membresía. |
| `commercial-expire` | Vencimiento por lote, secreto dedicado y repetición segura. Se prepara para un programador autorizado. |
| `commercial-admin` | Lectura restringida, acciones operativas y conciliación auditada. |

## Variables por entorno

| Ámbito | Variables |
| --- | --- |
| Build público | `PUBLIC_CATALOG_MODE`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Solo la clave pública se incorpora al navegador. |
| Functions · base | `APP_BASE_URL`, `COMMERCE_SUPABASE_URL`, `COMMERCE_SUPABASE_PUBLISHABLE_KEY`, `COMMERCE_SUPABASE_SERVER_KEY`, `COMMERCE_RATE_SECRET`, `COMMERCE_EXPIRY_SECRET` cuando se programe caducidad. Los secretos deben ser distintos. |
| Functions · operación | `COMMERCIAL_CHECKOUT_ENABLED`, `COMMERCIAL_CHECKOUT_MODE`, `COMMERCE_LIVE_CONFIRMED`, `COMMERCE_TAX_MODE=included`, `COMMERCE_RESERVATION_MINUTES` de 1 a 60, `COMMERCE_PICKUP_ENABLED` y `COMMERCE_MANUAL_DELIVERY_CENTS` cuando proceda. Usa un importe manual único y aprobado en MXN centavos. Con ambos métodos deshabilitados el checkout queda cerrado. |
| Functions · Checkout Pro | `MERCADOPAGO_ENVIRONMENT`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_MERCHANT_ID`, `MERCADOPAGO_WEBHOOK_SECRET`. La cuenta y la credencial deben coincidir con el entorno. |
| Functions · medios | Variables `MEDIA_*` y `CLOUDINARY_*` de `web/netlify/catalog-media.env.example`. Usar recursos autorizados para cada SKU. |

Usa `web/netlify/commerce.env.example` como inventario de claves. Mantén las variables servidor en el ámbito de Functions. Los modos `test` y `live` requieren dominios HTTPS y bases distintas. El modo `local` solo admite loopback para las pruebas de handlers e inyecta un proveedor simulado desde los runners. [Configuración de Mercado Pago](CP010_MERCADOPAGO_SETUP.md) · [Configuración de Cloudinary](CP008_EXTERNAL_SETUP.md)

## Validación y habilitación

1. Revisa de forma independiente cada commit y parche. Aplica la secuencia en un Supabase de prueba aislado. Configura Netlify de prueba con checkout deshabilitado y valida dominio exacto, Functions y catálogo.
2. Autoriza personal de operación, especificaciones, fotografías, precios con impuestos incluidos, stock contado, tarifas habilitadas y disponibilidad. Las 16 referencias conservan su clasificación y no se convierten en stock.
3. Ejecuta compras de prueba y el simulador oficial de webhooks. Verifica respuesta de firma, recuperación del pago, estados de error, callbacks, reserva, tracking, conciliación y privacidad. Comprueba el vínculo entre pago, orden comercial y preferencia de Checkout Pro con credenciales de prueba autorizadas. Verifica el retorno a la ruta dedicada de las preferencias nuevas. Valida también la carga autorizada de fotos y la caducidad programada con su secreto.
4. Revisa avisos, políticas, soporte, retención y respaldo. Configura el entorno live y la cuenta del comercio cuando haya autorización y una ventana de puesta en marcha. Mantén `COMMERCIAL_CHECKOUT_ENABLED=false` hasta terminar la verificación de la infraestructura y recibir aprobación de activación.
5. Tras una habilitación futura, verificación supervisada de estados, inventario, atención al cliente y registros del proveedor. Los accesos de producción y las pruebas con proveedores reales siguen **BLOCKED_EXTERNAL** en esta entrega.

## Estados y recuperación

La reserva se retiene al crear el pedido, se libera por caducidad o cancelación elegible y se asigna una única vez con aprobación válida. La asignación descuenta unidades físicas y reservadas. Un pago tardío o uno adicional activa revisión sin reservar otra vez. En preparación y listo para despacho exigen pago aprobado. Reembolso o contracargo preservan movimientos históricos y requieren que el operador acredite cualquier devolución física.

Ante un fallo, deshabilita nuevas compras con el flag. Conserva dominios, secretos, estructura, webhook y seguimiento para procesar pagos ya iniciados. Reconciliar por referencia e ID de pago sirve para verificar evidencia perdida, registrar diferencias y repetir una consulta sin volver a asignar stock. Las preferencias ambiguas solo se recuperan por coincidencia verificable. Revisa y concilia los pendientes antes de retirar Functions o credenciales. Para revertir una publicación futura, valida la compatibilidad de los handlers de pedidos en curso; conserva el esquema y las copias de respaldo durante la recuperación. Planea y prueba la restauración del respaldo en un entorno independiente antes de aplicarla.

## Privacidad y operación pendientes

Antes de recibir datos reales, el operador debe revisar el aviso de privacidad, finalidades, derechos ARCO, accesos autorizados, retención de PII separada de registros contables, supresión/anonimización, respaldos, respuesta a incidentes y contratos con proveedores. Confirma términos de compra, importe total, identidad y contacto comercial, condiciones de entrega, cambios, devoluciones y cancelaciones. El repositorio no fija plazos de retención ni sustituye la revisión legal o fiscal del comercio. [Ley de datos personales en posesión de particulares](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf) · [Observatorio de tiendas virtuales PROFECO](https://www.profeco.gob.mx/tiendasvirtuales/)

La operación local llega a listo para despacho, con recolección o entrega manual configurada. Las solicitudes de reembolso son registros internos. La conciliación solo consulta al proveedor. El plan conserva CP-012 para envíos y seguimiento, CP-013 para notificaciones transaccionales, CP-014 para dominio, SEO, privacidad y políticas, y CP-015 para validación comercial y lanzamiento.

## Reproducir localmente

Desde la raíz verifica el stack Supabase en loopback y aplica las migraciones al stack local. Desde `web/` ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check`, `npm.cmd run test:db` y `npm.cmd run build`. Ejecuta `npm.cmd run smoke -- --no-screenshots` después del build DEMO, `node scripts/test-commerce-concurrency.mjs` y `node scripts/test-checkout-browser.mjs --admin`. Para Auth y medios heredados ejecuta `npm.cmd run test:admin:local`. Todas las verificaciones comerciales locales usan fixtures sintéticos. [Evidencia y continuidad](CP011_COMMERCIAL_CHECKPOINT.md)
# Preparación de envíos, mensajes y publicación

Continúa con la [guía de entorno consolidada](ELECTROSHOP_ENVIRONMENT_SETUP.md), [paquetería](CP012_SHIPPING_SETUP.md), [notificaciones](CP013_NOTIFICATION_SETUP.md) y [dominio](CP014_DOMAIN_SETUP.md). Aplica las migraciones pendientes en orden en staging después de autorización, respaldo comprobado y revisión de RLS. Solo el operador habilita el checkout live mediante los controles documentados y la aprobación de políticas y configuración.
