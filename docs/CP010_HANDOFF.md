# CP-010 · checkout de invitado y Mercado Pago

La rama `cp-010-mercadopago-checkout` parte de CP-009 en `89bdb2553f142f19fe24c157b9115f623bafe56b`. El checkout predeterminado sigue siendo DEMO. El flujo comercial exige habilitación del servidor, selección verificada, inventario disponible y configuración válida.

## Arquitectura y comportamiento

- `commerce-settings.json` sirve el estado deshabilitado en Astro estático. Netlify lo reescribe a la Function `commercial-checkout`. Un flag de cliente nunca activa el cobro. Los productos de referencia siguen visibles y no se pueden pagar en el modo comercial. El límite mostrado para un SKU proviene de la proyección de inventario, hasta 99 unidades. La reserva transaccional vuelve a validarlo.
- `crear-pago` autoriza el origen, normaliza el pedido invitado y llama `checkout_pro_attempt`. La transacción prueba el importe aceptado contra el nuevo cálculo y evita reservar si hay una diferencia. Recolección pide nombre y correo. Entrega manual pide también teléfono y dirección mexicana. El proveedor recibe líneas, importes y referencia, sin recibir los datos de contacto guardados por Electro Shop.
- El primer intento reserva una sola creación de preferencia. Los reintentos reutilizan el enlace persistido. Si la llamada o el guardado quedaron ambiguos, se busca por referencia y se valida la única coincidencia contra la orden, el vendedor, las URLs, la vigencia, moneda y total. La ausencia o ambigüedad deja el pedido en revisión para evitar otra creación.
- `webhook-mp` verifica el HMAC del identificador de pago, identificador de solicitud y timestamp. Obtiene el pago de la API usando credenciales privadas, valida ID, vendedor, modo, referencia, moneda e importe, y aplica el registro transaccional de CP-009. Un evento sin registro no se reconoce como procesado. Se admiten timestamps firmados de hasta una hora, con tolerancia de cinco minutos hacia adelante. Los duplicados ya registrados se reconocen después de validar su firma. Un evento genuino fuera de ventana requiere conciliación.
- `/pedido/` elimina parámetros del proveedor sin usarlos como evidencia. El enlace seguro lleva un token de 256 bits en el fragmento, que se retira del URL tras cargar y se conserva en la sesión de esa pestaña. La página usa noindex, no-store y no-referrer. El cliente solo recibe el estado y los datos mínimos del pedido.
- El carrito se conserva al salir al proveedor, en intentos abandonados, con pago rechazado y mientras falta evidencia. Se limpia tras una aprobación verificada si la selección aún coincide con la que originó el pedido. Se puede reabrir una preferencia vigente mientras no haya un pago activo registrado. Rechazo o cancelación ofrecen volver al carrito para revisar otra compra.
- La migración `20261201062131_checkout_pro_attempts.sql` añade el entorno a los intentos, los flujos de preferencia, verificación y proyección de disponibilidad. Una disputa o contracargo se atiende como excepción. El reembolso o contracargo no restaura existencias físicas por sí solo.

## Reproducción

Ejecuta las migraciones en el stack local. Desde `web/`, ejecuta `npm.cmd run test`, `npm.cmd run test:db`, `node scripts/test-checkout-browser.mjs` y las verificaciones habituales. El runner conecta Astro estático a Supabase local y despacha las Functions reales con un transporte de pago simulado. Usa fixtures sintéticos y limpia sus propios registros.

El flujo externo de Mercado Pago y los redirects/webhooks alojados en Netlify permanecen **BLOCKED_EXTERNAL**. La cuenta del comercio, la aplicación de prueba, el dominio HTTPS, la prueba de contrato en el sitio del proveedor y la validación independiente son prerrequisitos. [Configuración externa](CP010_MERCADOPAGO_SETUP.md)

## Evidencia local — 2026-11-30

- PASS: check, lint, 132 Vitest, build estático y regresión DEMO con Edge/axe en cinco anchos.
- PASS: 161 pgTAP locales (53 + 16 + 27 + 37 + 28), incluido importe aceptado, idempotencia, cancelación, reembolsos, contracargos y conflictos.
- PASS: cuatro recorridos de catálogo, checkout, verificación y seguimiento con Supabase local, Functions y proveedor simulado. Se probó móvil/escritorio y claro/oscuro con axe. 16 capturas en docs/evidencia/CP-010/, fuera del commit.
