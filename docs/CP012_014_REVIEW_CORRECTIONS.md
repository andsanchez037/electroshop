# Revisión final CP-012–014

La base de corrección es `3f5a27a91c8fefc201d860d12f0a87f2c63ded6c` (`55dfd09a47981633ab081279df9ce80351151c9f`). La base del parche consolidado es `f8ceb456786041f73783430462f3b6dcb852d7b5`. La migración de revisión conserva los pedidos, recibos, pagos y expedientes previos.

## R-03 · Recuperar la creación de un envío

En **Administración → Envíos**, abre el pedido. Un fallo OAuth anterior al POST de creación o una denegación HTTP 401 del endpoint de creación registra un rechazo confirmado. **Archivar intento rechazado** conserva el identificador, cotización, evidencia, actor y fecha de resolución. El archivado vuelve a comprobar la membresía, el pago y la asignación. Exige una cotización nueva y deja el total pagado intacto.

Un timeout de creación, una respuesta inesperada y un resultado incierto de consulta mantienen el bloqueo. Revisa el registro de operaciones del proveedor con la cotización y hora del intento. Si encuentras un envío, captura su identificador en **Consultar y conciliar envío**. El servidor consulta el identificador y exige que corresponda a la misma tarifa antes de asociarlo. Si el proveedor no devuelve esa asociación o no puede establecer si existió el envío, conserva la retención y escala a soporte logístico con el expediente. El procedimiento de contingencia depende de evidencia autorizada del proveedor y de un futuro cambio revisado si se necesita registrar un nuevo tipo de evidencia. [Contrato oficial Skydropx API v1](https://api-pro.skydropx.com/es-MX/api-docs/legacy)

## R-04 · Cotización con varios artículos

Registra medidas y peso de cada unidad protegida y cajas con medidas internas y externas, tara, peso bruto máximo y tipo de embalaje. El cálculo apila las unidades protegidas en posición vertical, suma alturas y pesos, toma el máximo de largo y ancho y elige la caja válida de menor volumen exterior. Usa una sola caja y exige una clave común de mercancía para la solicitud de Carta Porte. Cuando no hay caja compatible, las opciones autorizadas de entrega manual y recolección siguen disponibles en checkout. La cotización de una unidad protegida es compatible con la configuración anterior sin cajas.

La firma liga la tarifa con el carrito completo, sus perfiles, el domicilio normalizado, la caja, el paquete calculado, proveedor, ambiente y vigencia. El servidor repite el cálculo. La vigencia del grant inicial es diez minutos. El pedido guarda la evidencia de embalaje y el precio de la cotización original, aunque el administrador cotice un nuevo envío.

## R-05 · Recuperación privada por correo

La notificación transaccional lleva al formulario general **Recuperar seguimiento**. La respuesta de solicitud tiene el mismo estado y cuerpo para coincidencias y solicitudes sin coincidencia. Los límites por IP y referencia usan claves hash. El worker reclama un correo cifrado por llamada y elimina el contenido cifrado al reclamarlo. Un fallo de entrega o una interrupción requieren otra solicitud después del intervalo por pedido. El correo de recuperación contiene una capacidad de un uso en un fragmento, que solo se canjea al pulsar **Confirmar recuperación**. El canje concede una vista de lectura por siete días. Los enlaces originales siguen funcionando y el retiro autorizado de contacto revoca ambas capacidades.

La ruta de recuperación hereda `no-store`, `noindex` y `no-referrer` de las rutas privadas y usa los recursos del sitio. Verifica la desactivación de clics y aperturas de correo antes de habilitar Resend. [Configuración de dominios de Resend](https://resend.com/docs/dashboard/domains/introduction)

## R-06 · Actualizar el seguimiento

El worker reclama hasta un envío activo por invocación. Cada reclamo dura hasta un minuto y tiene un identificador de lease. La ejecución de red tiene un límite de 18 segundos. El entorno comparte una pausa para limitar solicitudes concurrentes y respeta `Retry-After` cuando Skydropx responde con 429. Los errores programan un reintento con espera creciente de hasta seis horas. Un resultado satisfactorio programa la próxima consulta del envío a partir de 15 minutos.

La actualización administrativa sigue disponible y usa la misma transición que el worker. La evidencia exige el envío canónico. Los estados desconocidos y las observaciones antiguas no cambian la progresión, y los estados repetidos no generan otro evento. Los registros de pago son independientes.

## R-07 · Reconstruir fichas indexables

Un proceso autorizado puede llamar **catalog-refresh** después de publicar cambios del catálogo o consultar periódicamente si hay cambios pendientes. Compara la huella de fichas activas verificadas con precio y foto principal de producción. La huella incluye contenido comercial, categoría, especificaciones y medios. Los movimientos de stock, pedidos, pagos y rastreo no intervienen. Cada intento abre una ventana de 15 minutos. El estado `submitted` confirma que el hook aceptó la petición. Verifica el resultado del build y despliegue en el historial de Netlify y comprueba las páginas y el sitemap después de publicar.

Para una falla del hook, una primera instalación sin fichas elegibles o un rebuild urgente, usa el procedimiento manual. Con autorización, abre **Deploys** en el proyecto de producción y solicita el build de la rama configurada. Revisa HTML, robots y sitemap antes de darlo por concluido. El mecanismo conserva Astro estático, las rutas existentes y la protección de staging. [Build hooks de Netlify](https://docs.netlify.com/build/configure-builds/build-hooks/)

## R-08 · Contenido aceptado

Las páginas estáticas y Functions producen SHA-256 para los siete documentos a partir del título, versión, secciones y datos de identidad o contacto que cada página muestra. Checkout compara y envía las versiones y las huellas de su build. Functions recalcula y solo acepta coincidencias. La base conserva la huella de cada versión y del recibo de aceptación. Los recibos históricos conservan sus datos originales. Antes de habilitar ventas con documentos aprobados que ya se aceptaron bajo CP-014, registra versiones nuevas y publica la misma configuración autorizada en Build y Functions.

## Reproducción local

- Desde `web/` ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` y `node scripts/test-launch-build.mjs`.
- Con Docker Linux, ejecuta `node scripts/test-commercial-migrations.mjs --isolated-qa` sobre el proyecto desechable de QA. Sin la opción, el runner usa el contenedor local `electroshop-local` como anfitrión. En ambos casos crea bases temporales y valida el esquema limpio y las actualizaciones con datos.
- Para el navegador usa un proyecto desechable `electroshop-cp012-qa` bajo `web/node_modules/.cache/`, con API en `55421` y Postgres en `55422`. Aplica seed y migraciones de la revisión a ese proyecto y ejecuta `node scripts/test-checkout-browser.mjs --admin --shipping --notifications --launch --corrections --no-screenshots`. Usa Edge, axe, Auth local y proveedores simulados.
- Conserva los secretos en Functions y mantén desactivados los proveedores y llamadas programadas hasta validar la operación. [Variables de entorno](ELECTROSHOP_ENVIRONMENT_SETUP.md) · [Acciones del titular](ELECTROSHOP_OWNER_ACTIONS.md)
