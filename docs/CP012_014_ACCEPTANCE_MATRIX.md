# Aceptación local CP-012–014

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
