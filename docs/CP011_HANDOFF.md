# CP-011 · administración comercial

Rama local `cp-011-commercial-admin`, con base `22531d3ccb409090ccd23f1ce4437540297415a4`. El catálogo, la edición de ficha y fotografías, y el aislamiento de sesiones de administración se mantienen dentro de `/admin`. Los módulos comerciales comparten la sesión administrativa existente.

| Módulo | Operación |
| --- | --- |
| Resumen | Pedidos, pendientes, cola de preparación y excepciones. Indicadores de stock actuales. Bruto verificado, reembolsos y neto verificable de pagos registrados en el periodo UTC. El neto queda pendiente si hay un pago desconocido, disputa o contracargo en el periodo. |
| Productos | Alta y edición existentes, ficha de referencia/verificada, especificaciones y fotografías. El stock de referencia se identifica como DEMO. |
| Inventario | Stock físico, reservado y disponible, umbral, estado y movimientos. Cada cambio exige un motivo. La transacción conserva toda reserva activa y registra responsable y estado antes y después. |
| Pedidos | Listado paginado por fecha, con búsqueda de nombre/referencia y filtros de pago/cumplimiento. Detalle con líneas inmutables, contacto, entrega, reservas, intentos y auditoría. Acciones válidas por estado. |
| Pagos | Pagos verificados, importes, devoluciones, excepciones y vínculo al detalle. La conciliación acepta referencia e ID de pago, verifica la API del proveedor y registra solicitud, resultado o fallo. |
| Clientes | Coincidencia exacta por correo o teléfono normalizado. Muestra pedidos existentes. El contacto completo se consulta en el detalle autorizado. |

`commercial-admin` autoriza la sesión con GoTrue y cada RPC vuelve a comprobar la membresía vigente. Las rutas de lectura y escritura tienen conjuntos de acciones explícitos, límites de tamaño y tasa, validación de origen y errores sin detalles internos. La conciliación comprueba la membresía de nuevo antes de aplicar el resultado. No utiliza el importe ni el estado deseado por el navegador. Los cambios de stock y las acciones de pedido usan un UUID de operación para respuestas ambiguas. Las tablas de operaciones quedan detrás de los puentes de servicio y la auditoría es de solo inserción para la aplicación.

Solo un pedido aprobado y libre de excepciones puede avanzar de listo a en preparación y listo para despacho. La cancelación local solo se autoriza sobre un pedido pendiente sin pago registrado y sin una preferencia vigente. Una revisión manual puede liberar unidades retenidas; las unidades ya asignadas requieren una devolución física explícita para volver al stock. La solicitud interna de reembolso no cambia el pago. Solo el proveedor puede confirmar reembolso o contracargo. CP-012 definirá la transición de despacho a expedición.

Las métricas usan importes del registro local de pagos y fechas UTC de registro. El neto verificable corresponde a bruto menos reembolsos registrados; las comisiones, depósitos bancarios y costos del negocio no forman parte de esa métrica. Las operaciones se aplican con configuración del proveedor de su propio entorno. Un administrador puede seguir usando el catálogo con la integración de pago deshabilitada.

Desde `web/` ejecuta `npm.cmd run test:db`, `node scripts/test-commerce-concurrency.mjs`, `node scripts/test-checkout-browser.mjs --admin` y las verificaciones generales. El backend usa PostgreSQL, GoTrue y PostgREST locales; el runner invoca handlers de Functions con pagos sintéticos. [Continuidad](CP011_COMMERCIAL_CHECKPOINT.md) · [Preparación externa](COMMERCIAL_EXTERNAL_SETUP.md)

## Evidencia local — 30 de noviembre de 2026

- **PASS** en check, lint, 141 Vitest, seed de 16 fichas de referencia y build estático. El encabezado del carrito permanece disponible durante la hidratación.
- **PASS** en 205 aserciones pgTAP locales (53 + 16 + 27 + 37 + 28 + 44) y dos transacciones PostgreSQL compitiendo por la última unidad, con una sola reserva confirmada.
- **PASS** en Edge y axe en 360/1440 px, ambos temas. El administrador dio de alta la ficha y el stock, el invitado completó el flujo de compra simulado y el administrador preparó el pedido hasta listo para despacho. Se verificaron pago rechazado, expiración, aprobaciones tardías y conflictivas, importe incorrecto, cancelación, conciliación fallida, reembolso sintético y revocación.
- **PASS** en la regresión DEMO y flujo administrativo de CP-008 con GoTrue/PostgREST locales, Cloudinary simulado, aislamiento y restauración de recuentos de fixtures. 36 capturas CP-011 y 16 capturas CP-010 separadas de los commits.
- **PASS** en la auditoría npm completa y de producción con cero alertas después de actualizar Astro a 7.4.7, ESLint a 10.16.0 y TypeScript ESLint a 8.74.0. El lock resuelve cross-spawn 7.1.2 y minimatch 11.0.10. [Aviso Astro](https://github.com/advisories/GHSA-r3h5-4585-7x3w) · [Aviso cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Aviso minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249)

La evidencia de pago corresponde al proveedor simulado. Sigue pendiente verificar el contrato, credenciales y webhook de Mercado Pago en el entorno externo autorizado y validar las Functions alojadas y Cloudinary real. La tienda solo debe captar datos reales cuando estén aprobados privacidad, retención y requisitos de lanzamiento.
