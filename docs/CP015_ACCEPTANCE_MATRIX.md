# CP-015 · Matriz de aceptación inicial

| Criterio | Estado | Evidencia o dependencia |
| --- | --- | --- |
| Línea base local | PASS_STATIC | Commit y árbol coinciden con la entrega aceptada |
| Instalación y concurrencia locales CP-012–014 | PASS_LOCAL | Evidencia previa del paquete aceptado |
| Origen logístico R-09 y coordinación R-10 | PASS_LOCAL | Huella HMAC vinculada a cotización y envío, recotización de pedidos anteriores y lease compartido. Validación con Supabase y paquetería simulados |
| R-10 · Carrera integrada worker y administrador | PASS_LOCAL | Envío activo y proveedor simulado. Ambos órdenes de adquisición, una consulta por carrera, 429 desde ambas rutas, Retry-After compartido, pago estable y eventos sin duplicados |
| Inventario de migraciones alojadas | PASS_STATIC | Supabase informa dos migraciones registradas en el proyecto visible |
| Proyecto staging aislado, respaldo y restauración | BLOCKED_EXTERNAL | Falta identificar o provisionar el recurso de pruebas y verificar su configuración |
| Acceso a configuración Netlify y commit publicado | BLOCKED_EXTERNAL | No se cuenta con acceso verificado al proyecto de hosting |
| Cloudinary, Mercado Pago, Skydropx y Resend alojados | BLOCKED_EXTERNAL | Faltan recursos de prueba y evidencia de proveedor |
| Catálogo, inventario, identidad y políticas comerciales | BLOCKED_EXTERNAL | Requieren datos y aprobación del titular |
| Revisión jurídica y fiscal | BLOCKED_EXTERNAL | Requiere validación profesional aplicable |
| Despliegue productivo y ventas | BLOCKED_AUTHORIZATION | Dependen de aceptación de staging y autorizaciones separadas |
| WhatsApp | NOT_APPLICABLE | Canal opcional sin activación autorizada |
