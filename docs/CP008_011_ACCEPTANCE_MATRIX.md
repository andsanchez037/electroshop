# Matriz de aceptación CP-008–011

**2 de diciembre de 2026.** La verificación de este paquete se ejecutó contra PostgreSQL de Supabase en Docker y Microsoft Edge. El proveedor de pago y el transporte de medios usados en las pruebas locales son sintéticos. La revisión independiente y la aceptación para operar en producción están pendientes.

| Estado | Criterio |
| --- | --- |
| PASS_LOCAL | Verificado con pruebas ejecutadas localmente. |
| PASS_STATIC | Revisado por lectura de código, configuración o contrato oficial. |
| PASS_EXTERNAL | Verificado con evidencia de un servicio externo autorizado. Sin resultados de este tipo para CP-008–011. |
| BLOCKED_EXTERNAL | Depende de cuentas oficiales, infraestructura alojada o datos operativos. |
| BLOCKED_AUTHORIZATION | Requiere aprobación explícita del propietario para ejecutar la operación. |
| BLOCKED_DEPENDENCY | Una dependencia impide ejecutar la prueba local. |
| FAIL | La verificación final ejecutada falló. |
| NOT_APPLICABLE | Fuera del alcance de esta aceptación. |

| Alcance | Resultado local | Evidencia principal | Aceptación externa |
| --- | --- | --- | --- |
| CP-008 · catálogo, variantes, estado de verificación y medios | PASS_LOCAL | Smoke DEMO en cinco anchos y tres modos de tema; pgTAP de catálogo; pruebas unitarias de medios; sesión y rol contra Supabase local. | BLOCKED_EXTERNAL · imágenes autorizadas y Cloudinary alojado. |
| CP-009 · cotización, dirección, aislamiento e inventario | PASS_LOCAL | pgTAP comercial, Vitest, flujos en Edge y dos transacciones que compiten por una sola unidad. | BLOCKED_EXTERNAL · stock, precios, retiro y entrega operativos. |
| CP-010 · checkout, preferencia, webhook y seguimiento | PASS_LOCAL | Edge y proveedor sintético; Vitest del adaptador; pgTAP de pagos; pago confirmado solo al procesar el webhook firmado o reconciliar. | BLOCKED_EXTERNAL · cuenta oficial, firma y retornos reales en staging. |
| CP-011 · búsquedas, pagos, auditoría, conciliación, permisos y despacho | PASS_LOCAL | pgTAP de administración y correcciones; conciliación en Edge; autorización, revocación, caducidad y preparación. | BLOCKED_EXTERNAL · infraestructura alojada, asignación de roles y procedimiento operativo. |
| Corrección 1 · asociación de pago y preferencia | PASS_LOCAL · PASS_STATIC | Pruebas del GET canónico de pago y orden mercantil, vendedor, entorno y pertenencia exacta. Referencias, moneda e importe comprobados en PostgreSQL. | BLOCKED_EXTERNAL · campos y búsqueda de respaldo en cuenta oficial mexicana. |
| Corrección 2 · excepciones durables | PASS_LOCAL | Importe, moneda, referencias y asociación inválidos; repetidos, atrasados y no autenticados; consulta administrativa y trazabilidad. | BLOCKED_EXTERNAL · entrega/reintentos reales y alertamiento operativo. |
| Corrección 3 · límites de dirección | PASS_LOCAL | Calle 120; exterior 20; interior 20; instrucciones 200. Unicode y opcionales en React, Functions y SQL; límites y exceso en navegador/Vitest/pgTAP. | NOT_APPLICABLE. |
| Corrección 4 · recuperar seguimiento | PASS_LOCAL | Copiar, abrir, recargar y guardar enlace con fragmento; recuperación ante almacenamiento bloqueado o perdido; datos mínimos y `no-referrer`. | BLOCKED_EXTERNAL · redirecciones y políticas del sitio alojado. |
| Corrección 5 · índices de correo y teléfono | PASS_LOCAL | pgTAP verifica índice de correo y teléfono normalizado, retiro de duplicados y búsquedas por administración. | BLOCKED_EXTERNAL · comprobar migración e índices en staging autorizado. |
| R-01 · evidencia histórica, orden mercantil y concurrencia | PASS_LOCAL | pgTAP antes y después del ledger; carrera bloqueada por ID; corrección para el pedido original; ambas reservas intactas antes de la corrección. Las incidencias antiguas sin ID mercantil conservan el pedido original. | BLOCKED_EXTERNAL · confirmar contrato en staging; cualquier conciliación histórica requiere nueva evidencia del proveedor. |
| R-02 · retorno tardío y navegación manual | PASS_LOCAL | Vitest y Edge con dos pagos en la misma pestaña, retorno tardío, manipulación, historial, pestaña separada, reintento, recarga y pérdida de sesión. | BLOCKED_EXTERNAL · confirmar preservación de `orden` o presencia de `preference_id` en los tres retornos oficiales. |
| Base limpia y actualización | PASS_LOCAL | Once migraciones, semilla de 16 productos/4 categorías, pgTAP en base limpia y actualización sobre pedidos, pagos, incidencias y reservas existentes. | BLOCKED_EXTERNAL · respaldo y aceptación del esquema en staging. |
| Checkout deshabilitado por defecto | PASS_LOCAL | Build DEMO, `commerce-settings.json` deshabilitado y entradas de entrega con pruebas de autorización. | NOT_APPLICABLE · activar cobros o iniciar CP-012 queda fuera del alcance. |
| Credenciales de vendedor de prueba | PASS_LOCAL | El modo test acepta `APP_USR` y mantiene validación de entorno, vendedor y destino sandbox. 161 Vitest finales en 17 archivos, incluido el caso nuevo. | BLOCKED_EXTERNAL · confirmar URL sandbox y `live_mode` con credenciales oficiales. |
| Netlify · configuración, rutas y cabeceras | PASS_STATIC | Node 24, base `web`, salida `dist`, directorio predeterminado de Functions, rewrite de la sonda y cabeceras privadas del seguimiento. Se verificaron build estático y handlers en loopback. | BLOCKED_AUTHORIZATION · no se ejecutó deploy ni el runtime alojado. |
| Supabase · política de datos y roles | PASS_LOCAL | 277 pgTAP, incluidas 72 de correcciones; Auth real local, aislamiento/revocación y recuentos de limpieza. | BLOCKED_AUTHORIZATION · proyecto, respaldo, simulación de migraciones y verificación de staging. |
| Cloudinary · contrato e integración | PASS_LOCAL | Firma SHA-256 y ciclo de carga/consulta/asociación/retiro comprobado mediante transportes sintéticos; validación de JPEG, PNG, WebP y 4 MiB; namespace y permisos. | BLOCKED_EXTERNAL · cuenta, imagen de prueba y recursos alojados autorizados. |
| Webhook oficial y compras de prueba | PASS_STATIC | Contratos oficiales de firma, pago, orden mercantil y retorno revisados. Mercado Pago indica que un pago con credenciales de prueba no emite webhook; usar simulador del panel y registrar por separado la conciliación. | BLOCKED_EXTERNAL · firma alojada, eventos y transacciones verificadas con test oficial. |
| Regresión y paquete para revisión independiente | PASS_LOCAL | Vitest, pgTAP, concurrencia, migración limpia/upgrade, Edge/axe, auditorías con 0 vulnerabilidades y reproducción Git del parche. El manifiesto fija commit, árbol y SHA-256. | BLOCKED_AUTHORIZATION · aceptación por un revisor y operaciones externas pendientes. |
| Puesta en producción | NOT_APPLICABLE | Esta entrega prepara aceptación local. | BLOCKED_AUTHORIZATION · requiere evidencia de staging, insumos operativos y autorización de lanzamiento. |
| CP-012 a CP-014 | NOT_APPLICABLE | Envíos y guía, notificaciones, y preparación de lanzamiento pertenecen a sus checkpoints. | NOT_APPLICABLE en esta revisión. |

[Handoff anterior](CP011_FINAL_REVIEW_HANDOFF.md) · [Checklist externo](COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST.md) · [Procedimiento y acciones del propietario](ELECTROSHOP_OWNER_ACTIONS.md)
