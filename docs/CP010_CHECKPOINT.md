# CP-010 · checkpoint de continuidad

- Base CP-009 `89bdb2553f142f19fe24c157b9115f623bafe56b`, sobre CP-008 `cbaf90b7c7bac99b166134ae85824bdb7634bc6a`.
- Rama `cp-010-mercadopago-checkout`. El parche `CP010_REVIEW.patch` contiene solo este checkpoint y corresponde a su commit local.
- Checkout invitado, cotización y reserva del servidor, preferencia hospedada, webhook verificado y seguimiento redaccionado preparados.
- Las transacciones comerciales permanecen desactivadas por defecto. La prueba local usa un proveedor simulado. La verificación con credenciales reales de prueba y Netlify alojado permanece **BLOCKED_EXTERNAL**.
- CP-011 puede reutilizar la verificación de pago para conciliar y usar el inventario físico y la auditoría para operar pedidos. El estado aprobado solo procede de observaciones verificadas.
- [Implementación y evidencias](CP010_HANDOFF.md) · [Preparación de Mercado Pago](CP010_MERCADOPAGO_SETUP.md)
