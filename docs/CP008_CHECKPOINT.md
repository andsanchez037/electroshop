# CP-008 — continuidad del catálogo comercial

- Base publicada de CP-007: `d51227e23f86c4316224e99a8966cdef524479a6`. Implementación CP-008 local en `cp-008-commercial-catalog`.
- El catálogo conserva dieciséis fichas y existencias de referencia. La verificación de una ficha documenta su información, sin activar inventario transaccional ni pagos.
- Tema claro predeterminado, oscuro y sistema. El almacenamiento del tema es independiente del carrito.
- Las fotos autorizadas, el entorno Cloudinary y la operación real de Netlify Functions requieren verificación externa. El flujo de carga y recuperación se diseñó para validarse con mocks y Supabase local.
- CP-009 conserva la responsabilidad de órdenes, direcciones, inventario y reservas. [Handoff](CP008_HANDOFF.md) · [Requisitos externos](CP008_EXTERNAL_SETUP.md) · [Plan](../PROJECT.md#plan-comercial)
