# Preparación para CP-015 · Aceptación externa pendiente

CP-015 se prepara mediante este documento. La aceptación externa y cualquier activación requieren autorización independiente. El checkout publicado sigue en DEMO. Los resultados con Docker, Edge y proveedores simulados son evidencia local.

| Responsable | Acción | Criterio de aceptación |
| --- | --- | --- |
| Titular | Aprobar cuentas y cuotas para Supabase, Netlify, Cloudinary, Mercado Pago, Skydropx, Resend y Meta si corresponde | Titularidad, entornos separados y credenciales de mínimo privilegio en gestor de secretos |
| Titular y asesores | Confirmar identidad, RFC, domicilio, atención, impuestos, facturación, privacidad, devoluciones, reembolsos y garantías | Versiones autorizadas con fecha, datos de contacto comprobados y procedimiento ARCO y de incidentes |
| Titular y logística | Verificar fichas, costos y existencias físicas, fotos, embalaje, Carta Porte y condiciones de entrega | Evidencia de autorización por SKU, cotización de cobertura y flujo manual y de recolección definido |
| Titular | Elegir y adquirir dominio y autorizar DNS, certificados automáticos, redirecciones y publicación | TLS válido para dominio principal y alias. DNS de correo y endpoints previos conservados según plan de transición |
| Codex tras autorización | Preparar staging y aplicar solo migraciones faltantes en orden | Backup previo restaurado en un proyecto desechable. Migraciones 1–16 verificadas en orden. Confirmar semillas de referencia, datos existentes, RLS y permisos |
| Codex y titular | Probar Checkout Pro vendedor de prueba, Cloudinary y Functions alojadas | Webhook firmado, importe y vendedor, recuperación, tarjetas de prueba autorizadas, reversión, fotos protegidas y logs sanitizados |
| Codex y operador | Probar Skydropx, Resend y WhatsApp en ambientes aprobados | Cotización y etiqueta de prueba autorizadas, conciliación, entrega, webhook/worker firmados, revocación y panel operativo. WhatsApp solo si hay autorización y plantillas aprobadas |
| Titular y operación | Diseñar retención, monitoreo, respaldo, incidentes y reversión | Métricas y alertas de pago/envío/cola, dueño de guardia, restauración probada y criterios y umbrales de retiro aprobados |
| Titular | Revisar la aceptación independiente y autorizar paso a producción por separado | Todas las filas externas cuentan con evidencia vigente. Confirmar dominio, datos, políticas y modo de cobro nuevamente antes de autorizar |

Una reversión debe poder apagar nuevas compras y procesamiento programado, mantener el seguimiento de pedidos existentes y recuperar un deploy conocido. Conserva trazabilidad de pagos y envíos antes de revertir infraestructura. Evita reintentar eventos inciertos o aplicar migraciones destructivas como medida de contención. [Configuración externa](COMMERCIAL_EXTERNAL_SETUP.md) · [Checklist](COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST.md) · [Dominio](CP014_DOMAIN_SETUP.md) · [Variables](ELECTROSHOP_ENVIRONMENT_SETUP.md)

La aceptación alojada debe incluir la conciliación de un envío ambiguo con evidencia de Skydropx, una caja verificada con varios SKU, correo de recuperación con rastreo desactivado, controles de los workers y verificación de la huella del checkout publicado. El operador debe aprobar la frecuencia de invocación y el procedimiento de rebuild manual antes de configurar programación o el hook. Las capacidades y credenciales externas siguen pendientes de validación. [Correcciones R-03–R-08](CP012_014_REVIEW_CORRECTIONS.md)
