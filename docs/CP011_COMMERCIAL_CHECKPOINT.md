# Continuidad comercial de Electro Shop · CP-009 a CP-011

Repositorio `C:/Users/Andres/OneDrive/Escritorio/electroshop`. Producción conserva la línea publicada CP-007 en `d51227e23f86c4316224e99a8966cdef524479a6`, según la referencia local `origin/main`. CP-008, CP-009, CP-010 y CP-011 integran una línea local para revisión.

| Checkpoint | Base | Commit local | Rama |
| --- | --- | --- | --- |
| CP-008 | `d51227e23f86c4316224e99a8966cdef524479a6` | `cbaf90b7c7bac99b166134ae85824bdb7634bc6a` | `cp-008-commercial-catalog` |
| CP-009 | `cbaf90b7c7bac99b166134ae85824bdb7634bc6a` | `89bdb2553f142f19fe24c157b9115f623bafe56b` | `cp-009-commercial-backend` |
| CP-010 | `89bdb2553f142f19fe24c157b9115f623bafe56b` | `22531d3ccb409090ccd23f1ce4437540297415a4` | `cp-010-mercadopago-checkout` |
| CP-011 | `22531d3ccb409090ccd23f1ce4437540297415a4` | Commit de cierre identificado por la rama y el reporte de entrega | `cp-011-commercial-admin` |

Para obtener el identificador de CP-011 desde Git ejecuta `git rev-parse refs/heads/cp-011-commercial-admin`. Los tres parches `CP009_REVIEW.patch`, `CP010_REVIEW.patch` y `CP011_REVIEW.patch` se verifican sobre sus padres respectivos. Los artefactos históricos CP-004/006/007 y CP-008 permanecen en su historial o área de evidencias local.

- [CP-009](CP009_HANDOFF.md) establece el ledger de pedidos y stock, expiración, idempotencia y transiciones derivadas de verificación.
- [CP-010](CP010_HANDOFF.md) permite cotización y confirmación como invitado, preferencia hospedada, webhook firmado y acceso privado al pedido.
- [CP-011](CP011_HANDOFF.md) permite operar inventario, preparar pedidos, consultar datos de clientes y conciliar evidencia. El flujo se detiene en listo para despacho.
- [Guía externa consolidada](COMMERCIAL_EXTERNAL_SETUP.md) registra variables, secuencia de activación, recuperación y controles pendientes.

La suite local prueba el proveedor con transacciones sintéticas. La validación real de Cloudinary heredada de CP-008 y la comprobación externa del contrato Mercado Pago y Netlify siguen **BLOCKED_EXTERNAL**. Todos los checkpoints comerciales quedan pendientes de revisión independiente. CP-012 y posteriores continúan en el plan.


La revisión independiente posterior se atiende en un commit local adicional. [Handoff de correcciones y evidencia](CP011_CORRECTIONS_HANDOFF.md)

## Inventario versionado

Los parches contienen el diff completo. Las capturas y el trabajo local previo quedan fuera de los commits.

### CP-009 · 16 archivos

- `README.md`
- `docs/CP009_CHECKPOINT.md`
- `docs/CP009_HANDOFF.md`
- `docs/ESTADO.md`
- `supabase/migrations/20261201060824_commercial_orders.sql`
- `supabase/migrations/20261201061520_commercial_reservation_batches.sql`
- `supabase/migrations/20261201061731_commercial_inventory_audit_idempotency.sql`
- `supabase/tests/database/commercial_orders.test.sql`
- `web/netlify/commerce.env.example`
- `web/netlify/functions/commercial-checkout.ts`
- `web/netlify/functions/commercial-expire.ts`
- `web/netlify/functions/commercial-stock.ts`
- `web/netlify/lib/commerce.ts`
- `web/scripts/test-commerce-concurrency.mjs`
- `web/scripts/test-db.mjs`
- `web/src/commercial-api.test.ts`

### CP-010 · 36 archivos

- `README.md`
- `docs/CP010_CHECKPOINT.md`
- `docs/CP010_HANDOFF.md`
- `docs/CP010_MERCADOPAGO_SETUP.md`
- `docs/ESTADO.md`
- `supabase/migrations/20261201062131_checkout_pro_attempts.sql`
- `supabase/tests/database/checkout_pro.test.sql`
- `web/netlify/commerce.env.example`
- `web/netlify/functions/commercial-checkout.ts`
- `web/netlify/functions/crear-pago.ts`
- `web/netlify/functions/webhook-mp.ts`
- `web/netlify/lib/checkout-pro.ts`
- `web/netlify/lib/commerce.ts`
- `web/netlify/lib/mercado-pago.ts`
- `web/public/_headers`
- `web/public/_redirects`
- `web/scripts/test-checkout-browser.mjs`
- `web/scripts/test-db.mjs`
- `web/src/checkout-pro.test.ts`
- `web/src/components/Catalog.tsx`
- `web/src/components/ProductCard.tsx`
- `web/src/components/ProductDetail.tsx`
- `web/src/components/cart/CartContent.tsx`
- `web/src/components/cart/CartControls.tsx`
- `web/src/components/cart/CartDrawer.tsx`
- `web/src/components/cart/CartPage.tsx`
- `web/src/components/cart/GuestCheckout.tsx`
- `web/src/components/cart/OrderTracking.tsx`
- `web/src/data/cart.ts`
- `web/src/data/catalog.ts`
- `web/src/data/checkout-client.ts`
- `web/src/layouts/Layout.astro`
- `web/src/pages/checkout.astro`
- `web/src/pages/commerce-settings.json.ts`
- `web/src/pages/pedido.astro`
- `web/src/styles/shopping.css`

### CP-011 · 36 archivos

- `AGENTS.md`
- `PROJECT.md`
- `README.md`
- `REQUISITOS_EXTERNOS.md`
- `docs/COMMERCIAL_EXTERNAL_SETUP.md`
- `docs/CP011_CHECKPOINT.md`
- `docs/CP011_COMMERCIAL_CHECKPOINT.md`
- `docs/CP011_HANDOFF.md`
- `docs/ESTADO.md`
- `supabase/migrations/20261201063708_commercial_administration.sql`
- `supabase/tests/database/commercial_admin.test.sql`
- `web/netlify/functions/commercial-admin.ts`
- `web/netlify/functions/commercial-expire.ts`
- `web/netlify/functions/commercial-stock.ts`
- `web/netlify/lib/commerce.ts`
- `web/netlify/lib/commercial-admin.ts`
- `web/package-lock.json`
- `web/package.json`
- `web/scripts/commercial-admin-browser.mjs`
- `web/scripts/test-checkout-browser.mjs`
- `web/scripts/test-db.mjs`
- `web/src/commercial-admin.test.ts`
- `web/src/components/admin/AdminApp.tsx`
- `web/src/components/admin/CommercialCommon.tsx`
- `web/src/components/admin/CommercialOrderDetail.tsx`
- `web/src/components/admin/CommercialWorkspace.tsx`
- `web/src/components/cart/CartPage.tsx`
- `web/src/components/cart/GuestCheckout.tsx`
- `web/src/components/cart/OrderTracking.tsx`
- `web/src/data/admin-commerce.ts`
- `web/src/data/admin-source.ts`
- `web/src/data/checkout-client.ts`
- `web/src/pages/admin.astro`
- `web/src/pages/carrito.astro`
- `web/src/styles/admin.css`
- `web/src/styles/shopping.css`
