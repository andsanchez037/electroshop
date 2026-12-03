# Aceptación externa de la tienda comercial

**Estado al 2 de diciembre de 2026: BLOCKED_EXTERNAL.** Requiere un entorno de pruebas aislado, cuentas autorizadas y aprobación del operador. Conserva `COMMERCIAL_CHECKOUT_ENABLED=false` en producción. Consulta la matriz y el procedimiento de staging. [Matriz](CP008_011_ACCEPTANCE_MATRIX.md) · [Acciones del propietario](ELECTROSHOP_OWNER_ACTIONS.md)

## Mercado Pago Checkout Pro

- [ ] Obtener aplicación y cuentas oficiales de prueba con vendedor y comprador separados. Configurar `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_MERCHANT_ID` y `MERCADOPAGO_WEBHOOK_SECRET` en Functions, con `MERCADOPAGO_ENVIRONMENT=test` y `COMMERCIAL_CHECKOUT_MODE=test` en el sitio aislado.
- [ ] Crear una preferencia con precios del servidor y verificar su recuperación canónica. Confirmar vendedor, ID exacto, moneda, importe, caducidad, URL de notificación y las tres URLs de retorno configuradas.
- [ ] Probar retorno aprobado, pendiente y fallido. Confirmar la conservación de `orden`, documentar cuándo se recibe `preference_id` y probar métodos cuyo retorno omita un campo. Revisar dos órdenes en la misma pestaña, intentos repetidos, expiración y recuperación con enlace privado.
- [ ] Verificar `GET /v1/payments/{id}` y `GET /merchant_orders/{id}` para las cuentas de prueba. Confirmar `collector_id`, `live_mode`, referencias, pertenencia exacta en `payments[]`, `preference_id`, orden mercantil, importes y moneda. Si falta `order.id`, confirmar el comportamiento de búsqueda por referencia y la lectura canónica posterior. Registrar solo evidencia redactada.
- [ ] Registrar `/.netlify/functions/webhook-mp?source_news=webhooks` para el tópico de pago. Confirmar firma y entrega con el simulador. La guía oficial indica que las compras realizadas con credenciales de prueba no emiten notificaciones. Registrar compras y conciliación por separado y conservar la evidencia local para reintentos, eventos invertidos y duplicados si el simulador no los permite.

Fuentes oficiales: [URLs de retorno](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/configure-back-urls), [notificaciones de pago](https://www.mercadopago.com.mx/developers/en/docs/checkout-pro-preferences/payment-notifications), [lectura de orden mercantil](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/merchant-orders/get-merchant-order/get).

## Netlify

- [ ] Confirmar origen HTTPS y ruta de publicación de `web/`, bundle de Functions y rutas de catálogo, seguimiento, retorno, `commerce-settings.json`, checkout, webhook, caducidad y administración. Revisar `no-referrer` en seguimiento y retorno, incluido el sitio publicado.
- [ ] Revisar variables de build `PUBLIC_CATALOG_MODE`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. En Functions, revisar `APP_BASE_URL`, `COMMERCE_SUPABASE_URL`, `COMMERCE_SUPABASE_PUBLISHABLE_KEY`, `COMMERCE_SUPABASE_SERVER_KEY`, `COMMERCE_RATE_SECRET`, `COMMERCE_EXPIRY_SECRET`, `COMMERCE_TAX_MODE`, `COMMERCE_RESERVATION_MINUTES`, `COMMERCE_PICKUP_ENABLED` y `COMMERCE_MANUAL_DELIVERY_CENTS` según el método autorizado. Usar secretos independientes y revisar el bundle y logs sin publicar valores.
- [ ] Ejecutar pruebas alojadas con datos sintéticos. Habilitar el modo de prueba solo con autorización para ese entorno. El modo live requiere autorización separada y `COMMERCE_LIVE_CONFIRMED`. Conservar la configuración necesaria para seguimiento y webhooks al cerrar nuevas compras.

## Supabase

- [ ] Identificar con el operador el proyecto aislado y su historial de migraciones. Verificar respaldo restaurable, ventana operativa, acceso de lectura y responsable de recuperación.
- [ ] Revisar y aplicar en orden lexicográfico los archivos de `supabase/migrations/` desde el último aplicado, incluidos `20261201145926`, `20261202051439` y `20261202055758`. La secuencia completa se ejecutó localmente desde esquema de aplicación vacío. Consultar [configuración y orden de migraciones](COMMERCIAL_EXTERNAL_SETUP.md).
- [ ] Comparar permisos, RLS, filas y reservas antes y después. Probar acceso anónimo, usuario sin membresía, administrador, revocación y Functions. Detectar incidencias históricas sin orden mercantil retenida y contrastarlas con el proveedor antes de cerrar una discrepancia.
- [ ] Acordar cómo pausar nuevas compras y preservar el ledger y las reservas durante una recuperación, con restauración probada en staging.

## Cloudinary

- [ ] Aprovisionar entorno de staging y habilitar solo `MEDIA_APP_ORIGIN`, `MEDIA_SUPABASE_URL`, `MEDIA_SUPABASE_PUBLISHABLE_KEY`, `MEDIA_SUPABASE_SERVER_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` y `CLOUDINARY_MEDIA_ENV` correspondientes en Functions.
- [ ] Probar carga, lectura, transformación y borrado de una imagen autorizada. Validar tipo, tamaño, ruta de entorno, permisos, revocación, reintento y recuperación ante un fallo intermedio. Conservar evidencia redactada; revisar recursos huérfanos según [guía de medios](CP008_EXTERNAL_SETUP.md).

## Operación comercial

- [ ] Validar las fichas y derechos de imágenes, inventario físico, precios y moneda MXN por SKU. Separar productos ilustrativos y existencias de referencia.
- [ ] Aprobar identidad y datos de contacto del comercio, aviso de privacidad, retención de datos, términos, cancelaciones, devoluciones y atención al cliente.
- [ ] Confirmar cobertura, costos y plazos de entrega; definir horarios de recolección, responsables, caducidad, preparación, despacho y conciliación. Mantener pendientes capacidades fuera de CP-008–011 hasta autorización independiente. [Preparación externa del proyecto](../REQUISITOS_EXTERNOS.md)
# Controles adicionales CP-012–014

- [ ] Completar paquetería sandbox, recepción de una guía autorizada, reconciliación, recolección y bloqueo por reversión financiera.
- [ ] Completar correo verificado, firma y deduplicación de eventos, alerta de fallos y recuperación. Validar Meta y consentimiento únicamente si se activa ese canal.
- [ ] Verificar dominio, TLS, sitemap, canonicals, protección noindex de previews y rutas privadas, y enlaces de pago ya emitidos.
- [ ] Aprobar identidad, contacto, privacidad, términos y condiciones finales. Verificar el recibo de versiones y el proceso de solicitudes de privacidad.
- [ ] Confirmar copias restaurables, alertas, responsables, retención autorizada y reversión. [Preparación para CP-015](ELECTROSHOP_CP015_READINESS.md)
