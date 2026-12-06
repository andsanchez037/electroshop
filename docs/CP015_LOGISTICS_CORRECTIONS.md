# CP-015 · Correcciones logísticas R-09 y R-10

La cotización de Skydropx usa la geografía del origen y la solicitud de envío incluye datos del remitente. La aplicación calcula una huella HMAC versionada de esos valores normalizados y la vincula a la tarifa firmada. La migración guarda la huella con la tarifa seleccionada y la comprueba dentro de la transacción que reclama el envío. El pedido conserva su total y sus registros de pago.

Una tarifa anterior sin huella o una tarifa asociada a otro origen requiere una nueva cotización. En administración abre el pedido, selecciona **Cotizar paquetería con el paquete verificado** y confirma una tarifa nueva. Una creación incierta sigue retenida para conciliación y no permite reemplazar la tarifa mientras exista el intento.

La consulta manual y el worker comparten la compuerta de seguimiento del ambiente. Una consulta manual obtiene un lease de un minuto y solo aplica el resultado mientras conserve ese lease. Las respuestas 429 usan `Retry-After` en segundos o fecha HTTP para actualizar la pausa compartida. El servidor devuelve una respuesta de espera cuando otro proceso tiene la compuerta. Las consultas comprueban membresía antes de adquirir o completar el lease. La liberación por el servidor se conserva si la membresía cambia durante la consulta.

Para comprobar las correcciones, desde `web/` ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build` y `node scripts/test-commercial-migrations.mjs --isolated-qa`. El proyecto de QA aislado debe estar iniciado. El recorrido Edge usa `node scripts/test-checkout-browser.mjs --admin --shipping --notifications --launch --corrections --no-screenshots` y proveedores simulados.

Para reproducir la carrera integrada entre worker y administrador, agrega `--tracking-race` al recorrido Edge. El fixture mantiene un envío elegible y controla la respuesta del proveedor para comprobar ambos órdenes de adquisición, el límite 429 desde ambos caminos, la pausa compartida, el pago y los eventos de rastreo.
