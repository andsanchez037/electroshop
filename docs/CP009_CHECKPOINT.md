# CP-009 · checkpoint de continuidad

- Base CP-008 `cbaf90b7c7bac99b166134ae85824bdb7634bc6a`.
- Rama `cp-009-commercial-backend`. El parche local `CP009_REVIEW.patch` se genera desde esa base y corresponde al commit de cierre de la rama.
- Supabase local y Functions de pedidos, ajuste de inventario y vencimiento preparados. Escrituras autorizadas por servicio y ajustadas a la membresía vigente cuando interviene un administrador.
- Estado local de referencia. El checkout público sigue siendo DEMO y la activación comercial viene deshabilitada.
- CP-010 debe validar llamadas y notificaciones del proveedor, asociar cada intento al pedido, permitir a un invitado verificar el estado con su token y conservar la simulación por defecto.
- Para reproducir pruebas y consultar decisiones de inventario y privacidad, usa el [handoff](CP009_HANDOFF.md).
