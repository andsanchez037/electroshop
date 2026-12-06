# CP-013 · Notificaciones transaccionales

Continuidad local sobre CP-012 `2f41a885a75ce32de323f32274060687d24f7800`. El checkout conserva DEMO. La migración aditiva `20261203034646_transactional_notification_outbox.sql` agrega la cola privada y sus protecciones. El worker se encuentra desactivado de forma predeterminada. [Handoff](CP013_HANDOFF.md) · [Configuración](CP013_NOTIFICATION_SETUP.md)

El correo es el canal transaccional principal. WhatsApp exige activación, autorización de Meta, plantillas aprobadas y consentimiento del comprador por pedido. Los estados y reintentos se operan desde Notificaciones en `/admin`. La validación alojada permanece `BLOCKED_EXTERNAL`.
