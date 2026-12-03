# CP-012 · Entrega local de envíos

- `supabase/migrations/20261203032109_shipping_manual_fulfillment.sql` incorpora entrega manual y recolección con exclusión por pedido y auditoría. Las operaciones usan el bloqueo de fila que también adquieren las observaciones financieras. El servidor verifica la observación ganadora, monto, moneda, excepciones, reserva asignada y movimiento de salida.
- `supabase/migrations/20261203032611_shipping_provider_attempts.sql` registra tarifas, intentos duraderos, evidencia de proveedor, conciliación, consulta administrativa y seguimiento. Un fallo incierto conserva el intento y requiere una consulta de reconciliación. La verificación posterior preserva la evidencia si la solicitud ya salió y cambia la situación financiera.
- `web/netlify/lib/shipping*.ts` implementa el contrato entre adaptadores, la validación de datos, la firma de tarifas y los proveedores. Las Functions de checkout, pago y administración aplican las reglas sobre sus entradas normales. El servidor descarga los PDF desde destinos permitidos. Los clientes reciben el estado proyectado con las protecciones existentes de acceso privado, caché e indexación.
- `/admin` incluye el listado Envíos y sus filtros. El detalle mantiene la preparación y añade operación manual, cotización, creación, guía, seguimiento y conciliación. El costo operativo de una nueva cotización se audita por separado del total del pedido.

## Validación reproducible

Desde `web/`, ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check` y `npm.cmd run build`. Ejecuta `npm.cmd run test:db` con Supabase y Docker locales para la regresión base y `node scripts/test-commercial-migrations.mjs` para probar las migraciones desde cero y actualizar un esquema con pedidos de CP-011. El segundo runner crea y elimina sus bases temporales y ejecuta 53 aserciones de envío en cada modalidad.

Para Edge, usa un proyecto desechable en `web/node_modules/.cache/electroshop-cp012-qa`. Copia `supabase/config.toml`, `supabase/seed.sql` y las migraciones a su carpeta `supabase/`, ajusta `project_id` a `electroshop-cp012-qa` y usa los puertos `55421`, `55422` y `55420` para API, base y sombra. Inicia Supabase usando ese `--workdir`. Puedes excluir `realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`. Desde `web/`, ejecuta `node scripts/test-checkout-browser.mjs --admin --shipping`. El runner exige ese proyecto y el puerto de loopback antes de usar los fixtures. Las capturas sintéticas van a `docs/evidencia/CP-012`. Usa `--no-screenshots` para repetir sin artefactos. Al terminar, detén únicamente el proyecto desechable.

El smoke DEMO usa una compilación con `PUBLIC_CATALOG_MODE=demo` y `npm.cmd run smoke -- --no-screenshots`. El escenario comercial usa Supabase Auth local, Mercado Pago simulado y Skydropx simulado. [Configuración de logística](CP012_SHIPPING_SETUP.md)

## Resultados de la sesión

- `PASS_LOCAL` en check, lint, 166 Vitest, seed y build. El checkout estático reportó `enabled: false`. `git diff --check` sin errores.
- `PASS_LOCAL` en 277 aserciones base y 53 de envíos en cada instalación temporal, 13 migraciones desde cero, actualización con pedidos y excepciones, carrera de pagos y carrera de reservas. El asesor de seguridad local no reportó incidencias con nivel `warn` o superior.
- `PASS_LOCAL` en smoke DEMO con Edge y axe en cinco anchos. El runner comercial aislado pasó cuatro combinaciones de ancho y tema e incluyó cotización real del adaptador local, pago simulado autorizado, etiqueta PDF, despacho, entrega, registro manual y recolección. Las capturas son sintéticas.
- `BLOCKED_DEPENDENCY` en auditorías npm frescas. El endpoint del registro no respondió en este entorno. Los comandos offline finalizan con cero alertas y carecen de verificación actual contra el registro.
- `BLOCKED_EXTERNAL` para Skydropx alojado, Cloudinary, Mercado Pago y Netlify. La disponibilidad y los datos que devuelve un proveedor real se comprueban durante la aceptación externa.
