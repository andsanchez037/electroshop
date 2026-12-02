# Electro Shop · seguimiento final de CP-011

Base local `e600e34ddec55aace623eb984873387ad9c9a008` en `cp-011-commercial-admin`. El parche `CP011_FINAL_REVIEW.patch` corresponde al diff entre esa base y el commit de seguimiento.

## R-01 · vínculo del pago antes del primer asiento

La prueba de regresión reprodujo el defecto sobre la base anterior. Un pago P con preferencia de A y un importe incorrecto dejaba una incidencia, pero la siguiente observación con preferencia, importe y referencias válidas de B podía aprobar B y asignarle inventario.

La migración aditiva `20261202051439_checkout_payment_association_guard.sql` consulta las incidencias bajo el mismo bloqueo transaccional que protege cada pago. Un asiento existente conserva su asociación. Antes del primer asiento, una incidencia vinculada en el mismo entorno fija el pedido original. Una asociación incompatible se registra como conflicto en el pedido original. Un evento válido anterior a la incidencia abierta más reciente queda obsoleto y deduplicado. Una conciliación nueva y completamente verificada puede aprobar el pedido original y resolver sus incidencias sin perder el historial. Cuando los datos anteriores contienen más de un pedido para el mismo pago sin asiento, la ambigüedad queda en revisión.

## R-02 · pedido seleccionado al volver del proveedor

La capacidad del pago redirigido se guarda en una clave de sesión dedicada y se actualiza tras validar el destino de cada redirección. Abrir el enlace de otro pedido solo modifica el seguimiento manual. Las preferencias nuevas apuntan a `/pedido/retorno/`. Se pueden recuperar preferencias anteriores con las tres URLs de retorno originales en `/pedido/`. El retorno antiguo reconoce la consulta únicamente como señal de navegación. Una entrada antigua nueva sin consulta usa el contexto de pago si existe. Una entrada de historial marcada como seguimiento manual se recarga usando la última capacidad abierta manualmente en esa pestaña.

El retorno consulta únicamente la capacidad registrada para esa pestaña. Si el navegador rechaza la escritura al salir, se intenta borrar la capacidad anterior y se bloquea la redirección si se comprueba que quedó una capacidad obsoleta. Si no está disponible, se puede abrir el enlace privado guardado antes de salir. El valor de ningún parámetro del proveedor concede acceso ni confirma el pago. El token sigue en el fragmento de enlaces explícitos cuando falla el almacenamiento, se almacena como hash en PostgreSQL y no viaja en el retorno del proveedor. Las páginas mantienen no-referrer, no-store y la respuesta mínima de seguimiento.

## Reproducción

Desde `web/` ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check`, `npm.cmd run build`, las auditorías npm completa y de producción, y `npm.cmd run smoke -- --no-screenshots`. Con las migraciones aplicadas en Supabase local, ejecuta `npm.cmd run test:db`, `node scripts/test-commerce-concurrency.mjs`, `node scripts/test-checkout-browser.mjs --admin --no-screenshots` y `npm.cmd run test:admin:local`.

La validación real de Mercado Pago, incluida la ruta de retorno y el vínculo orden–preferencia–pago en la cuenta autorizada, y las Functions alojadas en Netlify siguen **BLOCKED_EXTERNAL**. El checkout sigue deshabilitado por defecto. La entrega usa el proveedor simulado y conserva la validación externa de Cloudinary pendiente.

## Evidencia del 1 de diciembre de 2026

- Pasaron 152 pruebas de Vitest y 271 aserciones de pgTAP. La suite de correcciones contiene 66 aserciones, con 19 adicionales para el vínculo antes del primer asiento, la deduplicación, la conciliación y la conservación de inventario. La carrera por la última unidad produjo una sola reserva.
- Cuatro recorridos de Edge con axe comprobaron el retorno dedicado y antiguo, dos pedidos en la misma pestaña, recargas, pestañas independientes, reintentos y rechazo de escritura con una capacidad anterior. El runner separa los clientes sintéticos para que las nuevas consultas de navegador no compartan el límite de las pruebas directas de fallos.
- Pasaron check, lint, seed:check, build, el smoke DEMO y la regresión de autenticación, revocación y medios con Supabase local y Cloudinary simulado. Se verificó no-referrer y noindex en la ruta de retorno.
- Las auditorías npm completa y de producción terminaron con cero vulnerabilidades. El único cambio de dependencias actualiza el `ws` transitivo de jsdom de 8.22.0 a 8.23.1 en el lockfile. [Aviso GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)

## Archivos del seguimiento

- `README.md`
- `docs/COMMERCIAL_EXTERNAL_SETUP.md`
- `docs/CP011_FINAL_REVIEW_HANDOFF.md`
- `docs/ESTADO.md`
- `supabase/migrations/20261202051439_checkout_payment_association_guard.sql`
- `supabase/tests/database/commercial_corrections.test.sql`
- `web/netlify/lib/mercado-pago.ts`
- `web/package-lock.json`
- `web/scripts/test-checkout-browser.mjs`
- `web/scripts/test-db.mjs`
- `web/src/checkout-pro.test.ts`
- `web/src/components/cart/GuestCheckout.tsx`
- `web/src/components/cart/OrderTracking.tsx`
- `web/src/data/checkout-client.ts`
- `web/src/data/checkout-paths.ts`
- `web/src/pages/pedido/retorno.astro`
