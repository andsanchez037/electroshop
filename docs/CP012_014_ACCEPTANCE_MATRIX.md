# Aceptación local CP-012–014

## Validación de los checkpoints antes de la revisión

| Criterio | Estado | Evidencia |
| --- | --- | --- |
| CP-012 · Cotización, total protegido, guía privada, despacho, entrega, recogida | PASS_LOCAL | Edge/axe integrado, 53 pgTAP en ambos recorridos de migración y tests de adaptadores |
| CP-012 · Pago verificado, bloqueo por incidencia o contracargo, asignación y doble guía | PASS_LOCAL | Inspección de permisos, reclamo transaccional, pruebas de reversión y reserva y carreras de pago/inventario |
| CP-013 · Cola, reintentos, leases y entrega simulada | PASS_LOCAL | 29 pgTAP en ambos recorridos, workers concurrentes desde Functions en Edge, historial sin destinatarios |
| CP-013 · HTML y texto, firmas, privacidad y WhatsApp voluntario | PASS_LOCAL | Vitest y pgTAP con firmas y pruebas de consentimiento sintéticas |
| CP-014 · Origen, SEO, robots, sitemap, políticas y preparación | PASS_LOCAL | Builds contextuales y Edge/axe, recibos y panel contra Supabase local |
| CP-014 · Retiro autorizado y evidencia comercial preservada | PASS_LOCAL | 23 pgTAP con restricciones de permisos y conservación de pago, inventario y recibo |
| Reinstalación y actualización de CP-011 con datos | PASS_LOCAL | 15 migraciones, suite pgTAP, inventario y asociaciones históricas |
| Operación alojada, sandbox de proveedores y dominio | BLOCKED_EXTERNAL | Requiere cuentas, credenciales y procedimientos del titular. [Checklist externo](COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST.md) |
| Publicación, migraciones remotas e inicio de operación real | BLOCKED_AUTHORIZATION | Autorización y aceptación separadas. [CP-015](ELECTROSHOP_CP015_READINESS.md) |
| Validación jurídica y fiscal de políticas | BLOCKED_EXTERNAL | Textos de preparación y esquema configurables. [Privacidad y políticas](CP014_PRIVACY_AND_POLICIES.md) |

## Revisión independiente R-03–R-08

| Hallazgo | Estado | Criterio local | Evidencia |
| --- | --- | --- | --- |
| R-03 | PASS_LOCAL | Conservar intentos, conciliar creación incierta y permitir una nueva tarifa solo con rechazo confirmado | pgTAP, mocks de Skydropx y reintentos concurrentes desde Edge |
| R-04 | PASS_LOCAL | Validar caja, peso, artículos, vigencia y total | Vitest, carrera de inventario de varios SKU y checkout de dos unidades en Edge |
| R-05 | PASS_LOCAL | Recuperar acceso privado con solicitud indistinguible, entrega cifrada y canje intencional de un solo uso | Vitest, pgTAP, vista previa y canje concurrente en Edge con correo simulado |
| R-06 | PASS_LOCAL | Proteger el reclamo concurrente, reintentos y avance de estados de envío y conservar los pagos | pgTAP, proveedor simulado, dos workers y actualización manual en Edge |
| R-07 | PASS_LOCAL | Solicitar un build por cambios en catálogo indexable con una pausa entre intentos y staging protegido | pgTAP, hook simulado y builds DEMO, staging y producción sintética |
| R-08 | PASS_LOCAL | Vincular aceptación con versiones y huellas del build y preservar recibos históricos y fixtures | Vitest, pgTAP, migración desde el CP-014 anterior y comprobación de las huellas estáticas |

Consulta los resultados del commit en el registro y la evidencia incluida en el paquete de esta revisión. El contrato desplegado, el correo, la paquetería, el hook y la programación quedan pendientes de aceptación externa. [Cambios y reproducción](CP012_014_REVIEW_CORRECTIONS.md) · [Registro](ESTADO.md)
