# CP-008 — preparación externa de fotografías y catálogo

**Estado:** configuración, prueba real de Cloudinary y despliegue de Functions en Netlify requieren autorización separada. La implementación local incluye un proveedor simulado y un stack Supabase desechable.

## Variables

Configura por contexto de entorno. Conserva las tres variables públicas actuales para el storefront. Las Functions usan una configuración separada.

| Variable | Uso |
| --- | --- |
| `PUBLIC_CATALOG_MODE`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Selección de fuente y lecturas públicas con RLS |
| `MEDIA_APP_ORIGIN` | Origen HTTPS exacto que sirve el panel, sin barra final. Loopback HTTP solo en desarrollo |
| `MEDIA_SUPABASE_URL`, `MEDIA_SUPABASE_PUBLISHABLE_KEY` | Mismo proyecto que el panel. Validación de sesión y RPC de pertenencia |
| `MEDIA_SUPABASE_SERVER_KEY` | Clave del proyecto habilitada para ejecutar el puente exclusivo de service role. Mantenerla en el ámbito Functions |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Entorno de producto y autenticación de la Function |
| `CLOUDINARY_MEDIA_ENV` | `development`, `staging` o `production`; define el espacio `electroshop/<entorno>/<producto>/<operación>` |

La plantilla `web/netlify/catalog-media.env.example` usa marcadores. Carga los valores reales por el gestor autorizado para Functions. Usa cuentas o entornos de producto separados. El alcance de la credencial Supabase del servidor es superior al de la clave pública. El código la utiliza exclusivamente tras verificar identidad y pertenencia por separado, para el único RPC transaccional de medios. La base vuelve a comprobar la membresía dentro de esa transacción.

## Secuencia por autorizar

1. Como operador, prepara un entorno de desarrollo o prueba que use fotos autorizadas y un origen propio. Verifica los nombres de nube y los identificadores de cuenta. Restringe los presets públicos, separa producción de pruebas y revisa Strict Transformations con los tamaños de entrega fijos de 240, 480, 768, 1080 y 1440 px.
2. Revisa respaldo, historial de migraciones y los permisos del RPC antes de aplicar la migración al entorno autorizado. El esquema extendido admite lecturas CP-007. El frontend CP-008 con Supabase requiere ese esquema.
3. Configura las variables con el ámbito correcto y publica la versión aprobada. La función reside en `web/netlify/functions/catalog-media.ts`, dentro del directorio predeterminado relativo a la base `web`.
4. Con una cuenta de prueba autorizada, valida carga firmada, lectura de metadata por el Admin API, entrega CDN con `c_limit,f_auto,q_auto`, edición, reemplazo, retirada y recuperación. Comprueba la negación para no administradores y ausencia de secretos en el build cliente.
5. En producción, coordina una ventana y examina la integración de GitHub con Supabase y la publicación automática de Netlify. Confirma primero el esquema y luego el despliegue de la aplicación y Function. El retorno a CP-007 puede conservar el esquema aditivo y los datos nuevos. Conserva respaldo y evidencia de activos asociados antes de cualquier recuperación.

## Recuperación

La Function firma cada carga del lado servidor y envía los bytes después de validarlos. El límite de 4 MiB deja margen al límite binario de Functions. El producto debe existir. Solo se permite una reserva de carga simultánea por producto y hasta seis fotos asociadas. Una sustitución conserva la foto anterior hasta que la nueva queda verificada y asociada. El historial de recuperación bloquea la reutilización de identificadores retirados.

Si una carga se interrumpe, espera dos minutos y pulsa **Actualizar galería** y **Recuperar carga**. La recuperación elimina el activo huérfano si existe. Si falla la retirada, **Completar limpieza** puede reintentar la eliminación después de corregir la configuración. Antes de eliminar un producto, retira las fotos y completa las operaciones pendientes. Para activos con deriva externa, el operador debe cotejar el identificador y el entorno del proveedor antes de actuar. El CDN entrega fotografías de producto públicas. Las políticas de Supabase restringen su descubrimiento a través del catálogo; enlaces previamente publicados pueden seguir accesibles mientras el CDN los conserve.

Fuentes oficiales. [Firmas de Cloudinary](https://cloudinary.com/documentation/authentication_signatures) · [API de carga](https://cloudinary.com/documentation/image_upload_api_reference) · [Límites de Netlify](https://docs.netlify.com/build/functions/configuration/) · [RLS de Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
