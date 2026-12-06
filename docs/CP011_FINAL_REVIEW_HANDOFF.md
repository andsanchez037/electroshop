# Electro Shop · entrega consolidada CP-008–011

Validación local del 1 de diciembre de 2026. La rama es `cp-011-commercial-admin` en `C:/Users/Andres/OneDrive/Escritorio/electroshop`. El HEAD inicial real era `e52b6f5d8c2c43b80e8a2cd2f6dec7dddfe0abda`, descendiente directo del HEAD indicado en la solicitud, `e600e34ddec55aace623eb984873387ad9c9a008`. La referencia local `origin/main` apuntaba a `d51227e23f86c4316224e99a8966cdef524479a6`. El índice inicial estaba vacío.

Esta entrega histórica corresponde a `da77d96c7d1ab91d5df5f7ee266fd5d119ebb5c9`. La revalidación del 2 de diciembre y el paquete identificado por SHA cubren desde el CP-011 original. [Matriz vigente](CP008_011_ACCEPTANCE_MATRIX.md) · [Acciones del propietario](ELECTROSHOP_OWNER_ACTIONS.md)

| Ancestro verificado | SHA |
| --- | --- |
| CP-008 | `cbaf90b7c7bac99b166134ae85824bdb7634bc6a` |
| CP-009 | `89bdb2553f142f19fe24c157b9115f623bafe56b` |
| CP-010 | `22531d3ccb409090ccd23f1ce4437540297415a4` |
| CP-011 | `eb6f457e178f82bb20baae90b30b88af5e1e33d7` |
| Correcciones originales | `e600e34ddec55aace623eb984873387ad9c9a008` |
| Primer seguimiento R-01/R-02 | `e52b6f5d8c2c43b80e8a2cd2f6dec7dddfe0abda` |

El SHA exacto de esta entrega se registra junto al parche en `docs/review/consolidated/CP011_FINAL_REVIEW.commit`. También se obtiene con `git log -1 --format=%H HEAD -- docs/CP011_FINAL_REVIEW_HANDOFF.md` en la entrega. El parche en esa misma carpeta representa el diff completo desde `e52b6f5`. El archivo homónimo en la raíz corresponde al seguimiento anterior.

## Hallazgos y correcciones

- **Asociación de pago y preferencia.** Las Functions validan el pago obtenido directamente del proveedor. Verifican el vendedor y entorno y comprueban la pertenencia del ID en la orden mercantil canónica antes de usar su preferencia. PostgreSQL valida referencias, moneda e importe. La búsqueda por referencia sirve para localizar un candidato y requiere la lectura canónica posterior.
- **Excepciones y R-01.** Un importe incorrecto podía dejar solo una incidencia y permitir la reasignación posterior a otro pedido antes del primer asiento. `20261202051439` preserva el pedido original bajo bloqueo transaccional por ID de pago. La revisión consolidada detectó que la primera incidencia todavía perdía la asociación mercantil: una orden mercantil distinta, presentada con la preferencia del mismo pedido, podía sustituir a la original. `20261202055758_checkout_exception_merchant_guard.sql` conserva el ID mercantil en evidencia privada cuando hay asociación canónica; un ID contradictorio nunca reemplaza el retenido. Una observación posterior completamente validada para la asociación original puede conciliarse; una anterior a la evidencia pendiente conserva el tratamiento de evento obsoleto. Las excepciones históricas conservan su pedido y quedan con un ID mercantil nulo si ese dato nunca se almacenó. El contrato administrativo continúa mostrando solo los campos sanitizados.
- **Direcciones.** Calle 120, exterior 20, interior 20 e instrucciones 200. Se conserva la normalización en React, Functions y restricciones de datos, con pruebas para límites, Unicode, opcionales y valores rechazados.
- **Seguimiento y R-02.** Se conserva el enlace privado antes de salir al pago. La separación previa del almacenamiento evitaba que una visita manual sustituyera el pago en curso, pero un segundo lanzamiento reemplazaba la capacidad única y podía mostrar otro pedido al volver de un pago anterior. Además, dos entradas manuales restauraban el último enlace visto. El retorno ahora contrasta `orden` y, si llega, `preference_id` con el contexto que se guardó al redirigir. Un retorno antiguo requiere la preferencia exacta. Cada entrada manual tiene su propia clave de sesión; el historial solo guarda el identificador de esa clave. Si la sesión se pierde o no se puede recuperar el vínculo, se pide el enlace privado. La consulta elimina los parámetros del retorno y conserva el token fuera del callback; el seguimiento usa `no-referrer`, exposición mínima y hash en PostgreSQL.
- **Índices.** Sin cambios de esquema adicionales para contactos. Se conserva el índice de correo y el índice de teléfono normalizado compatible con la búsqueda y se verifica la ausencia de duplicados.

Se revisaron adicionalmente las transiciones de reservas, pago, cancelación, preparación, devolución sintética y despacho; recuperación de preferencia; deduplicación; firma del webhook; asociación autenticada; RLS; privilegios, rutas de búsqueda y roles administrativos; revocación; auditoría y permisos de medios. La cuenta mexicana oficial y su comportamiento de retorno siguen pendientes de verificación alojada. [Contrato de retorno](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/configure-back-urls) · [API de orden mercantil](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/merchant-orders/get-merchant-order/get) · [Notificaciones](https://www.mercadopago.com.mx/developers/en/docs/checkout-pro-preferences/payment-notifications)

## Archivos y alcance

- **Runtime:** `web/netlify/lib/{checkout-pro,mercado-pago}.ts`, `web/src/data/{checkout-client,checkout-paths}.ts`, `web/src/components/cart/{GuestCheckout,OrderTracking}.tsx`.
- **Base de datos:** una migración aditiva `20261202055758_checkout_exception_merchant_guard.sql` y seis nuevas aserciones en `supabase/tests/database/commercial_corrections.test.sql`.
- **Pruebas:** `web/src/{checkout-pro,checkout-tracking}.test.ts`, `web/scripts/{test-checkout-browser,test-db,test-commercial-migrations}.mjs`.
- **Documentación:** `PROJECT.md`, `README.md`, `REQUISITOS_EXTERNOS.md`, `docs/{ESTADO,COMMERCIAL_EXTERNAL_SETUP,CP011_FINAL_REVIEW_HANDOFF,CP008_011_ACCEPTANCE_MATRIX,COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST}.md`.

## Evidencia reproducible

Comandos desde `web/`, salvo el comando Git. Se usó Supabase CLI v3 contra loopback y Edge headless. El build usó DEMO y una clave pública sintética local.

| Ejecución | Resultado |
| --- | --- |
| `npm.cmd run check` · `npm.cmd run lint` | PASS_LOCAL · sin diagnósticos ni errores de lint. |
| `npm.cmd run test` | PASS_LOCAL · 160 pruebas Vitest en 17 archivos. |
| `npm.cmd run seed:check` · `npm.cmd run build` | PASS_LOCAL · semilla reproducible de 16 referencias; 10 páginas y sonda con `enabled:false`. |
| `supabase migration up` · `npm.cmd run test:db` | PASS_LOCAL · destino 127.0.0.1, 277 pgTAP en siete archivos, incluidos 72 de correcciones. |
| `node scripts/test-commercial-migrations.mjs` | PASS_LOCAL · dos bases aisladas; 11 migraciones desde un esquema de aplicación vacío, semilla 16/4, y 72/72 aserciones. Actualización con pedidos, accesos, ledger, excepciones y stock previos preservados. Dos sesiones compitieron por el mismo pago: la segunda esperó el bloqueo y ambos pedidos quedaron pendientes hasta validar el primero; una sola asignación. |
| `node scripts/test-commerce-concurrency.mjs` | PASS_LOCAL · dos transacciones, una unidad, una reserva confirmada. |
| `node scripts/test-checkout-browser.mjs --admin --no-screenshots` | PASS_LOCAL · cuatro recorridos comerciales en 360/1440 px y ambos temas, con axe; dos pagos, retornos tardíos, manipulación, recuperación, pestañas, inventario, administración, conciliación y revocación. |
| `npm.cmd run smoke -- --no-screenshots` | PASS_LOCAL · catálogo, ficha, foco, temas y axe en cinco anchos; cuatro flujos DEMO, dos pestañas, sincronización de carrito y confirmación. |
| `npm.cmd run test:admin:browser` · `npm.cmd run test:admin:local` | PASS_LOCAL · aislamiento, renovación, expiración, revocación, CRUD y REST con Auth local; medios con transporte simulado; axe y limpieza. |
| `npm.cmd audit --fetch-retries=0 --fetch-timeout=20000` · `npm.cmd audit --omit=dev --fetch-retries=0 --fetch-timeout=20000` | PASS_LOCAL · 0 vulnerabilidades en cada consulta. |
| `git diff --check` · `git diff --cached --check` | PASS_LOCAL · árbol e índice revisados; parche completo, sin binarios agregados ni credenciales. |

## Preservación y criterio de entrega

Las cuatro modificaciones locales previas eran `.env.example`, `web/.env.example`, `docs/CP004_HANDOFF.md` y la sección independiente de CP-004 de `docs/ESTADO.md`. Permanecen sin preparar en el índice. Se preservaron los 106 archivos no rastreados iniciales, incluidos capturas, parches previos y demás evidencias. El parche consolidado y su manifiesto se entregan como dos archivos nuevos sin rastrear. El índice queda vacío después del commit. Las bases sintéticas desechables y los datos de prueba se limpiaron.

La implementación queda lista para revisión independiente local. El checkout comercial permanece deshabilitado por defecto. La cuenta y los retornos oficiales de Mercado Pago, las Functions alojadas, la migración de staging, Cloudinary y la preparación operativa siguen **BLOCKED_EXTERNAL**. Los parámetros de navegación solamente permiten cotejar el contexto del navegador; donde el proveedor no devuelva una referencia coincidente ni la preferencia, el enlace guardado es la ruta de recuperación. [Matriz](CP008_011_ACCEPTANCE_MATRIX.md) · [Checklist externo](COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST.md)
