# CP-008 — catálogo comercial, fotografías y temas

La rama `cp-008-commercial-catalog` parte de `d51227e23f86c4316224e99a8966cdef524479a6`, merge de CP-007 verificado y publicado. El desarrollo se hizo en el repositorio original. CP-009 queda para pedidos, direcciones, inventario y reservas transaccionales.

## Cambios

- Tema claro predeterminado, oscuro y sistema. Un script pequeño establece el tema antes del primer render, guarda la selección local y sigue al sistema cuando corresponde. Astro e islas React consumen las mismas variables. Las fotografías conservan sus colores.
- La migración `20261201053814_commercial_catalog.sql` agrega estado de ficha, marca y modelo opcionales y moneda MXN. Guarda especificaciones ordenadas y media vinculada por UUID. Los productos existentes conservan sus IDs, SKU, categoría, precio y existencias de referencia. Solo se actualizan descripciones coincidentes con el texto histórico del seed, con los textos de referencia que antes se resolvían en la presentación.
- El seed local requiere el esquema vigente. Su upsert omite fichas ya marcadas como verificadas.
- La ficha lee descripción, especificaciones y fotos del origen configurado. La portada es la primera posición. Las fotos se solicitan al CDN con transformaciones y tamaños acotados. La tarjeta muestra un segundo ángulo si existe. El fallback ilustrado y el checkout simulado siguen vigentes.
- El panel permite editar especificaciones, ordenar fotografías por teclado, elegir la principal y editar texto alternativo. Primero se guarda el producto. Luego se puede cargar, sustituir o retirar una fotografía desde su ficha. Archivos seleccionados se previsualizan localmente y el progreso de transferencia se anuncia.
- `/.netlify/functions/catalog-media` verifica GoTrue y la RPC de permisos antes de acceder al proveedor. Una segunda comprobación precede a la asociación después de cargar. Una cuenta autenticada no puede escribir directamente en media ni usar el puente privilegiado. El esquema privado conserva las reservas, los retiros y los identificadores jubilados para recuperación.

## Incorporación de un SKU real

1. Confirma SKU, nombre, categoría, descripción, precio en centavos MXN y estado de publicación. Mantén separadas las existencias de referencia del inventario real.
2. Carga marca, modelo y especificaciones únicamente si están respaldados por la ficha del fabricante o evidencia equivalente.
3. Guarda la ficha oculta. Reábrela y asocia las fotos autorizadas por orden. Registra texto alternativo de cada ángulo y revisa portada, miniaturas y ampliación.
4. Revisa contenido y disponibilidad de referencia. Marca los datos verificados y publica la ficha con autorización del operador. Retira referencias obsoletas solo cuando se autorice.

## Evidencia y reproducción

Usa Node 24. En `web/`, ejecuta `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run seed:check` y `npm.cmd run build`. Con Microsoft Edge, ejecuta `npm.cmd run smoke -- --cp008-evidence` y `npm.cmd run test:admin:browser -- --cp008-evidence`. Para el stack desechable local ya migrado, usa `npm.cmd run test:db` y `npm.cmd run test:admin:local`. La integración con el proveedor simulado reacredita Auth y PostgreSQL locales sin transmitir fotografías a Cloudinary.

El parche de implementación contiene texto. Las fuentes WOFF2 son las mismas de CP-007. Las capturas se conservan como evidencia aparte. [Estado y resultados](ESTADO.md) · [Configuración y recuperación](CP008_EXTERNAL_SETUP.md)

Edge y axe comprobaron 360, 390, 768, 1024 y 1440 px. El flujo completo de carrito y checkout pasó a 360 y 1440 px en ambos temas, tanto con el catálogo de referencia como con Supabase local. La galería de la evidencia pública conserva las ilustraciones. Las capturas del editor y de la zona de carga usan datos sintéticos en `docs/evidencia/CP-008/`.

La verificación incluye 93 pruebas Vitest y 96 aserciones pgTAP. La regresión de administración comprobó permisos REST, revocación y limpieza en GoTrue y PostgreSQL locales. El handler realizó las transiciones reales de base de datos con un proveedor Cloudinary simulado. La ejecución bajo Netlify y la comprobación de Cloudinary real permanecen **BLOCKED_EXTERNAL**. [Bitácora de CP-008](ESTADO.md#2026-11-30--cp-008--catálogo-comercial-en-revisión-local)
