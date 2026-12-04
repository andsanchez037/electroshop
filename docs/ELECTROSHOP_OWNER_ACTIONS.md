# Electro Shop · acciones del propietario para CP-008–011

**Al 2 de diciembre de 2026.** Las pruebas de este paquete son locales. El sitio publicado de CP-007 sigue siendo la referencia de producción y el checkout comercial conserva `COMMERCIAL_CHECKOUT_ENABLED=false` por defecto. Para staging bastan recursos y cuentas de prueba. Captura resultado, fecha, entorno y responsable sin copiar secretos, datos personales, enlaces privados ni respuestas completas del proveedor.

## 1. Trabajo local completado

- Se verificaron catálogo, imágenes, carrito, checkout DEMO, checkout comercial simulado, administración, RLS, revocación, conciliación, migraciones nuevas y actualización con datos. El paquete distingue la evidencia técnica de la revisión independiente pendiente.
- El adaptador acepta el formato `APP_USR` documentado para el vendedor de prueba de Checkout Pro. El prefijo no identifica el entorno. Se conserva el modo explícito, el destino sandbox en prueba y la verificación de vendedor y `live_mode` en el pago.
- En la sesión local solo se identificaron nombres de variables públicas del catálogo. No se encontró configuración comercial, enlace local de Netlify ni referencia vinculada de Supabase. La existencia de recursos de staging fuera del repositorio queda por confirmar con su propietario.

## 2. Trabajo que Codex puede repetir localmente

- **Opcional para la revisión.** Volver a comprobar el SHA del ZIP y reproducir el parche y las pruebas con los comandos del paquete. No requiere credenciales de terceros. El resultado esperado es el árbol Git indicado, checkout deshabilitado y datos de prueba eliminados.
- **Antes de realizar operaciones externas.** Codex puede revisar un plan de cambios, convertir las verificaciones en una bitácora y contrastar resultados redactados. El propietario define primero los recursos autorizados, el alcance y la ventana.

## 3. Autorizar staging y asignar responsables

- **GitHub, Netlify, Supabase, Mercado Pago y Cloudinary · obligatorio antes de staging · BLOCKED_AUTHORIZATION.** Identifica el repositorio y el commit que se revisarán, el responsable de integración, los proyectos de prueba existentes y el alcance autorizado por plataforma. Comparte los nombres o URL de staging y si existen permisos de lectura, configuración, despliegue o migración. Comparte el mínimo acceso mediante los roles de cada plataforma. Codex podrá comprobar que las referencias apuntan a recursos de prueba y preparar un plan de cambios. El criterio de salida es un inventario de destinos y un responsable que pueda detener la prueba. [Gestión de acceso de GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings) · [Panel de Netlify](https://app.netlify.com/) · [Panel de Supabase](https://supabase.com/dashboard)

## 4. Preparar credenciales de prueba

| Orden y estado | Acción del propietario | Qué puede completar Codex con autorización | Evidencia esperada |
| --- | --- | --- | --- |
| **4.1 Supabase · obligatorio antes de migrar staging · BLOCKED_EXTERNAL** | Elegir un proyecto aislado y obtener URL y clave publicable desde el diálogo **Connect**, o en **Settings → API Keys**. Crear una clave de servidor de ese proyecto para Functions. Preparar acceso de operador a migraciones y respaldo. | Verificar proyecto, historial, permisos, RLS y esquema. Ejecutar el procedimiento de staging con autorización explícita. | Referencia del proyecto confirmada, respaldo restaurable, once versiones aplicadas según el historial del entorno y lecturas/denegaciones esperadas. |
| **4.2 Mercado Pago · obligatorio antes de probar pagos · BLOCKED_EXTERNAL** | En **Tus integraciones → aplicación Checkout Pro → Cuentas de prueba**, confirma el vendedor de prueba y crea o identifica comprador de prueba mexicano separado. En **Credenciales de prueba** obtiene el Access Token de la aplicación. Guarda ese valor como `MERCADOPAGO_ACCESS_TOKEN` y el User ID del vendedor como `MERCADOPAGO_MERCHANT_ID`. El dueño o un operador con acceso a la app debe poder configurar Webhooks y consultar las transacciones del vendedor. | Comparar la configuración de prueba con el vendedor de la preferencia y verificar pago y orden mercantil por API. | Vendedor/entorno coincidentes, preferencia canónica y redirección sandbox. Si el proveedor no entrega una URL sandbox compatible o devuelve `live_mode` inesperado, se detiene la aceptación. |
| **4.3 Cloudinary · obligatorio antes de aceptar medios alojados · BLOCKED_EXTERNAL** | Elegir un entorno de producto de staging y en **Console → Settings → API Keys** disponer de API key y secret de ese entorno. Se requiere acceso de Upload API y lectura del recurso por Admin API. Facilitar una imagen de prueba autorizada. | Verificar firma y ciclo de vida de un recurso aislado en la carpeta de staging. | Carga, lectura, reemplazo y eliminación verificadas, incluidas las denegaciones al usuario revocado y la limpieza del recurso de prueba. |

[Claves de Supabase](https://supabase.com/docs/guides/api/api-keys) · [Mercado Pago: cuentas de prueba](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/test-accounts) · [Mercado Pago: credenciales](https://www.mercadopago.com.mx/developers/en/docs/your-integrations/credentials) · [Cloudinary: API Keys](https://cloudinary.com/documentation/developer_onboarding_faq_find_credentials)

## 5. Preparar y aceptar infraestructura alojada

### 5.1 Supabase staging

**Obligatorio para staging · BLOCKED_AUTHORIZATION.** El propietario aprueba la ejecución, el respaldo y una prueba de restauración en otro destino aislado. Configura Authentication para operadores de prueba y Data API para el esquema público. Mantén `electroshop_private` fuera de los esquemas expuestos. Crea cuentas sintéticas de administrador y usuario normal y autoriza al operador a otorgar la membresía de staging. La clave publicable va al navegador. Claves de servidor y contraseña de base se administran en los canales de secretos de la plataforma.

Después de autorización, en una copia exclusiva de staging, confirma el proyecto en el panel y en CLI v3. Usa la referencia aprobada en los tres pasos. Conserva una copia probada del esquema, datos y roles antes de aplicar. Mantén separados staging y producción y evita incluir el seed DEMO en una base con datos operativos.

```text
supabase migration list --remote=STAGING_PROJECT_REF
supabase db push --remote=STAGING_PROJECT_REF --dry-run --skip-vault
supabase db push --remote=STAGING_PROJECT_REF --skip-vault
supabase migration list --remote=STAGING_PROJECT_REF
```

En **SQL Editor** del proyecto de staging, registra versiones, recuentos y permisos agregados. Compara con los valores registrados antes de migrar.

```sql
select version from supabase_migrations.schema_migrations order by version;
select schemaname, tablename, rowsecurity
from pg_tables where schemaname in ('public', 'electroshop_private')
order by 1, 2;
select p.oid::regprocedure as function_name,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as server_exec
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and p.proname in ('checkout_pro_verified_observation','commercial_admin_reconcile','commercial_guest');
select indexname from pg_indexes
where schemaname='electroshop_private' and tablename='order_contacts'
order by indexname;
select count(*) as products from public.products;
select count(*) as orders from electroshop_private.orders;
select count(*) as exceptions from electroshop_private.payment_exceptions;
select count(*) as inconsistent_inventory from electroshop_private.inventory
where reserved < 0 or physical < reserved;
```

Confirma que las tres Functions privilegiadas de la consulta admiten solo el rol de servidor, que hay un índice de correo y uno funcional de teléfono normalizado y que las cuentas de prueba acreditan catálogo público, aislamiento de pedidos, acceso de administrador y denegación tras revocación. Verifica conciliación y reservas usando un SKU de prueba. Si aparecen discrepancias, detén escrituras nuevas, conserva logs redactados y reconcilia ledger y reservas antes de cualquier recuperación. Prueba restaurar en otro destino y coordina la recuperación con el propietario antes de alterar el entorno que contiene datos. [Comandos de destinos](https://supabase.com/docs/guides/local-development/local-and-hosted-projects) · [Respaldo y restauración](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

### 5.2 Netlify staging

**Obligatorio para pruebas alojadas · BLOCKED_AUTHORIZATION.** El propietario elige un proyecto separado o contexto de staging aislado con URL HTTPS estable. En **Project configuration → Developer settings → Continuous deployment → Build settings**, verifica la configuración del origen y comprueba el SHA aprobado en **Deploys**. `netlify.toml` fija base `web`, build `npm run build`, publicación relativa `dist` y Node 24. Netlify descubre Functions en `web/netlify/functions`. En **Project configuration → Environment variables**, usa valores por contexto.

| Ámbito | Variables requeridas o condicionadas |
| --- | --- |
| Build | `PUBLIC_CATALOG_MODE`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. |
| Functions de comercio | `APP_BASE_URL`, `COMMERCE_SUPABASE_URL`, `COMMERCE_SUPABASE_PUBLISHABLE_KEY`, `COMMERCE_SUPABASE_SERVER_KEY`, `COMMERCE_RATE_SECRET`, `COMMERCE_TAX_MODE`, `COMMERCE_RESERVATION_MINUTES`. Para el método aprobado, `COMMERCE_PICKUP_ENABLED` y/o `COMMERCE_MANUAL_DELIVERY_CENTS` en MXN centavos. |
| Functions de pagos y expiración | `COMMERCIAL_CHECKOUT_MODE`, `COMMERCIAL_CHECKOUT_ENABLED`, `COMMERCE_LIVE_CONFIRMED`, `MERCADOPAGO_ENVIRONMENT`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_MERCHANT_ID`, `MERCADOPAGO_WEBHOOK_SECRET`. Si se aprueba un programador de caducidad, `COMMERCE_EXPIRY_SECRET` separado. |
| Functions de medios | `MEDIA_APP_ORIGIN`, `MEDIA_SUPABASE_URL`, `MEDIA_SUPABASE_PUBLISHABLE_KEY`, `MEDIA_SUPABASE_SERVER_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_MEDIA_ENV=staging`. |

En staging, comienza con `COMMERCIAL_CHECKOUT_MODE=test`, `MERCADOPAGO_ENVIRONMENT=test`, `COMMERCE_LIVE_CONFIRMED=false` y `COMMERCIAL_CHECKOUT_ENABLED=false`. Tras autorización, Codex puede verificar el deploy de revisión, sus siete Functions, el rechazo de operaciones sin sesión o firma y `GET /commerce-settings.json` con `enabled:false`. Comprueba rutas directas y recargas de Astro, en especial `/pedido/` y `/pedido/retorno/`. Ambas deben emitir cabeceras `no-referrer`, `private, no-store` y `noindex`. El rewrite de la sonda debe llegar a `/.netlify/functions/commercial-checkout`. Comprueba secretos ausentes del navegador y mensajes de error sanitizados. Tras aprobación separada, activa la prueba comercial solo en ese destino.

Si falla un deploy autorizado, en **Deploys** selecciona el deploy verificado anterior y revisa **Publish Deploy**. Restringe la publicación automática si pudiera reemplazar la recuperación. Mantén seguimiento y webhooks para pedidos en curso. La reversión de sitio no revierte las migraciones. [Functions y runtime](https://docs.netlify.com/build/functions/configuration/) · [Variables y ámbitos](https://docs.netlify.com/build/environment-variables/get-started/) · [Rollback](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/)

### 5.3 Checkout Pro y webhook de staging

**Obligatorio para aceptar pagos · BLOCKED_EXTERNAL.** En **Tus integraciones → aplicación → Webhooks**, el operador configura el entorno de prueba, selecciona el evento **Pagos** del flujo de preferencias y registra la URL HTTPS `STAGING_ORIGIN/.netlify/functions/webhook-mp?source_news=webhooks`. Guarda el secreto de firma como `MERCADOPAGO_WEBHOOK_SECRET` en Functions. Usa el simulador de Webhooks del panel para comprobar entrega y firma. El proveedor documenta que los pagos de prueba con credenciales de prueba no emiten notificaciones; registra evidencia de compras de prueba y del simulador por separado.

Para compras de prueba, inicia sesión en incógnito con el comprador mexicano de prueba y usa las tarjetas y casos publicados por el proveedor. Confirma preferencia y retorno autorizado, GET de pago y pertenencia del ID en la orden mercantil canónica. Conserva solo respuestas resumidas. La asociación debe coincidir en vendedor, entorno, referencia, preferencia, importe y moneda. `order.id` y el fallback por referencia se deben confirmar en el entorno mexicano. La llegada de `orden` o `preference_id` en los retornos también depende de esa verificación. [Preferencia](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/create-preference/post) · [Pago](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/get-payment/get) · [Orden mercantil](https://www.mercadopago.com.mx/developers/en/reference/online-payments/checkout-pro-preferences/merchant-orders/get-merchant-order/get) · [Retornos](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/configure-back-urls) · [Webhooks](https://www.mercadopago.com.mx/developers/en/docs/checkout-pro-preferences/payment-notifications)

| Caso | Acción y resultado esperado |
| --- | --- |
| Aprobado, pendiente, rechazado | En tres pedidos de prueba usa `APRO`, `CONT` y `OTHE` según la guía publicada. La URL de retorno no cambia el pedido por sí sola. La conciliación de administrador consulta al proveedor; solo una aprobación comprobada asigna existencias. |
| Reintento | Reanuda un pedido pendiente y confirma misma preferencia y una reserva. En dos pestañas, abre enlaces de ambos pedidos y vuelve de cada intento. Un retorno tardío inválido debe pedir el enlace privado. |
| Duplicado | Repite mediante simulador si ofrece la misma identidad o mediante el runner sintético ya acreditado. Espera una sola transición, sin segunda asignación ni duplicación de incidencias. |
| Diferido o reordenado | Conserva las horas del proveedor y del servidor y verifica el estado canónico. Ante una reentrega, confirma que un evento anterior no revierte uno más reciente. Registra por separado las pruebas locales donde el panel no permita controlar el orden o la demora. |
| Firma inválida | Sobre el endpoint de staging autorizado, envía una solicitud sintética con firma inválida. Espera 401 y cero incidencias nuevas. |
| Asociación o monto incompatible | Usa pruebas sintéticas de integración y PostgreSQL para inconsistencias controladas. En staging, inspecciona GET canónico y compara con los valores esperados; si el proveedor no permite simular la discrepancia, registra esa cobertura como local. Una discrepancia no debe asignar inventario. |
| Pago tardío | En el entorno autorizado, reserva y deja expirar el pedido de prueba. Solo si Checkout Pro permite completar el pago de prueba posterior, concilia y comprueba revisión manual y cero asignación automática. La suite local cubre ese caso. |
| Conciliación | Con administrador de staging, verifica el pago y la auditoría de la acción. Repite como usuario sin membresía y administrador revocado; exige denegación. |

[Procedimiento oficial de compras de prueba](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases)

### 5.4 Cloudinary y medios

**Obligatorio para aceptar medios · BLOCKED_EXTERNAL.** Con el entorno y permisos de 4.3, el propietario autoriza carga y borrado de medios sintéticos. Codex puede verificar desde la Function la firma, la asociación al SKU, el namespace `electroshop/staging/<producto>/<operación>`, la recuperación del recurso en CDN y que el secreto quede en Functions. Usa JPEG, PNG o WebP de hasta 4 MiB. Prueba asociación de imagen principal, reemplazo, retiro y actualización en el catálogo. Con una cuenta revocada y con un ID ajeno al producto o entorno, comprueba denegación. Simula una interrupción autorizada y reintenta la operación mediante el flujo de recuperación; compara el registro SQL y el recurso de la consola antes de retirar manualmente un recurso huérfano. Elimina los recursos sintéticos y restaura el estado del SKU. [Upload API](https://cloudinary.com/documentation/image_upload_api_reference) · [Preparación de medios](CP008_EXTERNAL_SETUP.md)

## 6. Información comercial y fases posteriores

**Obligatorio antes de producción · BLOCKED_EXTERNAL.** El propietario puede preparar en paralelo estas decisiones y aprobar los registros autorizados.

| Ya existe en el repositorio | Falta del operador |
| --- | --- |
| Nombre de interfaz Electro Shop y estructura de catálogo | Razón social, confirmación del nombre comercial, domicilio aplicable y canales de contacto/soporte. |
| Cuatro categorías, 16 SKU ilustrativos, fichas, precios y stock DEMO, y moneda MXN | Catálogo definitivo por SKU y variante, características y descripciones respaldadas, imágenes propias o licenciadas, precios autorizados en MXN e inventario físico inicial. |
| Recolección y entrega manual configurables, reservas, estados y permisos de administrador | Almacén, zonas, costo, horarios, plazo, responsables de preparación y despacho, conciliación y atención; lista de administradores autorizados y proceso de alta, revocación y auditoría. |
| Configuración con impuesto incluido y flujo para registrar decisiones e incidencias | Tratamiento de impuestos, facturación y CFDI definidos por el comercio; avisos de privacidad, conservación de datos, términos, cancelaciones, devoluciones, reembolsos y garantías aprobados. |
| Integración Checkout Pro y conciliación | Cuenta mercantil productiva, titularidad, permisos y proceso de liquidación. Se prepara aparte después de staging. |

**Dependencias de fases futuras.** CP-012 cubre envíos, guías y rastreo seguro. CP-013 cubre notificaciones transaccionales. CP-014 cubre dominio, SEO, privacidad, políticas comerciales y preparación de lanzamiento. El propietario debe aprobar cuáles son necesarias para operar y en qué etapa. [Plan de checkpoints](../PROJECT.md)

## 7. Autorizar producción

**Obligatorio antes de activar · BLOCKED_AUTHORIZATION.** Requiere revisión independiente del paquete, aceptación de staging, aprobación operativa y una autorización explícita y separada para integración, deploy, migraciones de producción y activación. Define responsable y ventana de recuperación. Conservar el flag apagado hasta comprobar que los recursos de producción están separados, las políticas fueron aprobadas, el inventario y precios están cargados y existen monitoreo y conciliación. Solicitar credenciales productivas solo cuando corresponda a esa fase y provisionarlas directamente en la plataforma.
# Actualización CP-012–014

Para la siguiente revisión, confirma datos y políticas del negocio, entrega y logística, cuentas Resend y Skydropx, WhatsApp si se decide habilitarlo, origen canónico y plan de respaldo y reversión. Entrega evidencia independiente por ambiente y guarda secretos fuera del repositorio. [Responsables y aceptación](ELECTROSHOP_CP015_READINESS.md) · [Variables por ambiente](ELECTROSHOP_ENVIRONMENT_SETUP.md)

Para R-03–R-08, logística debe verificar los embalajes por SKU, las cajas y el acceso al expediente de Skydropx para conciliar retenciones. El responsable de correo debe confirmar que la cuenta desactiva el seguimiento de clics y aperturas. El responsable de publicación debe confirmar la rama del hook y quién puede invocarlo o lanzar el build manual. El titular debe aprobar las nuevas versiones de documentos que ya se hayan aceptado con el CP-014 anterior. Estas verificaciones externas quedan `BLOCKED_EXTERNAL`. [Procedimientos de revisión](CP012_014_REVIEW_CORRECTIONS.md)
