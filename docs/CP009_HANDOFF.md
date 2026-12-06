# CP-009 · pedidos, stock y base transaccional

La rama local parte de CP-008 en `cbaf90b7c7bac99b166134ae85824bdb7634bc6a`. CP-009 mantiene la tienda y el checkout DEMO existentes. El esquema, las Functions y sus pruebas constituyen la base local para el próximo checkpoint autorizado.

## Contratos y migraciones

- `20261201060824_commercial_orders.sql` crea inventario, pedidos y contactos/direcciones separados, líneas con SKU/nombre/precio inmutables, reservas, movimientos, intentos y observaciones de pagos, auditoría y límites de solicitudes. Todo dato transaccional vive en `electroshop_private`, con RLS y privilegios de tablas revocados a clientes y al rol de servicio.
- `20261201061520_commercial_reservation_batches.sql` ordena los bloqueos de stock al vencer varios pedidos, omite identificadores internos de las cotizaciones y añade la fecha de pedido a la respuesta del cliente.
- `20261201061731_commercial_inventory_audit_idempotency.sql` ubica la clave de idempotencia en la auditoría de ajustes.
- `commercial-checkout` anuncia disponibilidad por GET. Por POST del mismo origen admite `quote`, `create` y `get`. El cuerpo de creación usa SKU y cantidades, método de entrega, datos de contacto, UUID de idempotencia y un token aleatorio de 32 bytes en hexadecimal. Solo el hash del token se conserva. El seguimiento retorna referencia, fechas, líneas, totales y estados.
- `commercial-stock` verifica la sesión mediante Supabase Auth y la membresía dentro de la transacción. Cada ajuste físico o de umbral exige motivo y clave única. Las operaciones solo las ejecuta el puente de servicio.
- `commercial-expire` acepta POST con un secreto separado y procesa hasta 100 pedidos por llamado. Una aplicación de programación podrá invocarlo cuando exista autorización. En CP-009 se invoca manualmente y localmente.

## Inventario, precios y estados

El disponible es físico menos reservado. Una transacción de checkout verifica que producto y categoría estén activos, que el producto tenga estado `verified` y que exista inventario suficiente. Mantiene los registros de stock bloqueados en orden estable hasta insertar las líneas y reservas. Los registros DEMO conservan su stock de referencia. Una aprobación a tiempo asigna la reserva y reduce físico y reservado una vez. Rechazo, cancelación observada o caducidad liberan la reserva. Una aprobación tardía genera una excepción de cumplimiento sin descontar físico. Un segundo pago aprobado abre revisión y la asignación permanece única.

El pago y el cumplimiento son ejes separados. El pago admite pendiente, en proceso, aprobado, rechazado, cancelado, reembolsado, reembolso parcial, contracargo y desconocido. El cumplimiento inicia en espera. Puede resultar listo para preparar, cancelado o en revisión. Los estados posteriores de preparación, despacho y entrega se reservan para sus flujos autorizados. Las excepciones financieras se conservan en auditoría.

Todos los cálculos usan centavos MXN y el precio verificado de Catálogo como precio final con impuestos incluidos. Solo se habilitan recolección local explícita o entrega manual con importe configurado. El plazo inicial es de 20 minutos, configurable entre 1 y 60. Un pedido reintentado con el mismo UUID exige el mismo contenido y el mismo token. Una observación de pago exige referencia, monto, moneda, evento y pago, y el rol de servicio. CP-010 incorporará la comprobación del proveedor.

## Reproducción local

1. Desde la raíz verifica que `supabase status` indica `127.0.0.1` y ejecuta `supabase migration up --local`.
2. Desde `web/`, ejecuta `npm.cmd run test:db` y `node scripts/test-commerce-concurrency.mjs`. El conjunto transaccional usa fixtures que se revierten, y la prueba concurrente borra sus fixtures sintéticos por identificador.
3. Ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check`, `npm.cmd run build` y `npm.cmd run smoke -- --no-screenshots`. Usa el modo DEMO y un destino de loopback para las pruebas.
4. Para invocar los handlers en desarrollo, usa `web/netlify/commerce.env.example` como inventario de variables privadas. CP-009 acepta solo modo local y destinos de loopback. Crea y administra fixtures verificados por separado. Los logs de la Function deben permanecer libres de cuerpos, claves y tokens.

El operador deberá validar las condiciones de precios con impuestos incluidos, el inventario físico y los términos de entrega antes de activar cualquier canal comercial. El recorrido con un proveedor real y los entornos alojados corresponde a verificación externa.

## Evidencia local — 2026-11-30

- PASS: check (0 errores, advertencias o sugerencias), lint, 104 Vitest, seed de 16 referencias y build estático de 8 páginas.
- PASS: 133 pgTAP local (53 + 16 + 27 + 37), con TAP individual sin omisiones. Dos transacciones compitieron por la última unidad y una sola confirmó la reserva.
- PASS: smoke del recorrido DEMO con Edge/axe, cinco anchos y ambos temas. Se verificaron galería, búsqueda, carrito y checkout simulado.
