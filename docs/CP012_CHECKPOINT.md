# CP-012 · Envíos, recolección y seguimiento

Base de continuidad `f8ceb456786041f73783430462f3b6dcb852d7b5` en `cp-011-commercial-admin`. El trabajo continúa en la rama local `cp-012-014-launch-preparation`. Las migraciones anteriores conservan su contenido. [Handoff](CP012_HANDOFF.md) · [Configuración](CP012_SHIPPING_SETUP.md)

- Cliente. El checkout ofrece recolección y entrega manual con la configuración existente. La paquetería usa un perfil de paquete validado para una unidad, cotiza en el servidor e incluye el monto de la tarifa seleccionada en el total autorizado. El seguimiento conserva la capacidad privada del pedido.
- Administración. La sección Envíos filtra operaciones y permite organizar despachos, registrar guías, cotizar un paquete confirmado, descargar una etiqueta privada, conciliar un intento y actualizar el rastreo. La recolección se confirma desde el detalle del pedido.
- Datos. Las migraciones `20261203032109_shipping_manual_fulfillment.sql` y `20261203032611_shipping_provider_attempts.sql` agregan tablas privadas, transiciones y proyecciones. Las acciones que compran guías, despachan o completan recolección verifican pago, incidencias y asignación. Se conserva el pedido original si el costo de operación de la paquetería cambia.
- Checkout DEMO predeterminado. La ejecución contra Skydropx, la aceptación externa y el uso de guías reales siguen `BLOCKED_EXTERNAL`.
