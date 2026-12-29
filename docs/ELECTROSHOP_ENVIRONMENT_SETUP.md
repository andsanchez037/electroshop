# Variables de Electro Shop

Copia `web/.env.electroshop.example` a `web/.env` o usa el mecanismo local de Netlify Dev para Functions. Conserva las plantillas anteriores. Las variables públicas solo contienen orígenes, opciones visibles o claves publishable. En Netlify asigna cada valor al contexto y ámbito indicados. Para variables de Build y Functions usa configuraciones idénticas durante la misma versión de publicación. El contexto `CONTEXT` lo aporta Netlify y determina la indexación. El modo prueba usa sus propios proyectos y credenciales. [Ámbitos de Netlify](https://docs.netlify.com/build/environment-variables/overview/)

| Variable | Propósito | Requerida | Acceso | Origen | Ubicación local | Ámbito Netlify | Prueba y producción | Si falta |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `PUBLIC_CATALOG_MODE` | Fuente del catálogo | Requerida | Pública | Operador | `web/.env` | Build y Functions para el rebuild | `demo` local. `supabase` cuando se autorice | Catálogo DEMO |
| `PUBLIC_SUPABASE_URL` | Origen del API para RLS | Condicional | Pública | Supabase API Settings | `web/.env` | Build | Proyecto de cada ambiente | Modo Supabase no disponible |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave cliente protegida por RLS | Condicional | Pública | Supabase API Keys | `web/.env` | Build | Publishable del ambiente | Modo Supabase no disponible |
| `PUBLIC_SITE_URL` | Origen canónico HTTPS | Condicional | Pública | Dominio verificado en Netlify | `web/.env` | Build y Functions | Separar staging y producción | Sin canónicos ni indexación y ventas live cerradas |
| `PUBLIC_SITE_NAME` | Nombre de metadatos | Opcional | Pública | Operador | `web/.env` | Build | Nombre público autorizado | Electro Shop |
| `PUBLIC_INDEXING_ENABLED` | Consentimiento operativo para indexar | Opcional | Pública | Operador | `web/.env` | Build y Functions para el rebuild | Solo contexto de producción aprobado | Noindex y sitemap vacío |
| `PUBLIC_ORDERS_WHATSAPP` | Número que recibe los pedidos del carrito | Opcional | Pública | Titular | `web/.env` | Build, definido en `netlify.toml` | 52 y 10 dígitos | Checkout en simulación |
| `TELEGRAM_BOT_TOKEN` | Bot que avisa de los pedidos por chat | Opcional | Servidor | BotFather | `web/.env` | Functions | Solo producción | Pedido solo por WhatsApp |
| `TELEGRAM_CHAT_ID` | Chat que recibe los avisos | Opcional | Servidor | Titular | `web/.env` | Functions | Solo producción | Pedido solo por WhatsApp |
| `APP_BASE_URL` | Origen confiable de Functions y callbacks | Requerida para comercio | Servidor | Sitio Netlify o loopback local | `web/.env` | Build y Functions | Loopback local y HTTPS externo | Functions comerciales cerradas |
| `COMMERCE_SUPABASE_URL` | Origen de Supabase para Functions | Condicional | Servidor | Supabase API Settings | `web/.env` | Functions | Loopback local y HTTPS externo | Comercio cerrado |
| `COMMERCE_SUPABASE_PUBLISHABLE_KEY` | Clave para verificar sesión en Functions | Condicional | Servidor | Supabase API Keys | `web/.env` | Functions | Publishable del ambiente | Comercio cerrado |
| `COMMERCE_SUPABASE_SERVER_KEY` | Acceso a RPC privadas | Condicional | Servidor | Supabase API Keys | `web/.env` | Functions | Secreto del ambiente | Comercio cerrado |
| `COMMERCIAL_CHECKOUT_ENABLED` | Activación comercial del servidor | Opcional | Servidor | Operador | `web/.env` | Functions | Activación independiente por ambiente | DEMO |
| `COMMERCIAL_CHECKOUT_MODE` | Modo de operación | Condicional | Servidor | Operador | `web/.env` | Functions | `local`, `test` o `live` | Comercio cerrado |
| `COMMERCE_DEPLOYMENT_CONTEXT` | Aprobación explícita del contexto de ventas live | Condicional | Servidor | Operador de Netlify | `web/.env` | Functions | `production` solo en despliegue aprobado | Comercio live cerrado |
| `COMMERCE_LIVE_CONFIRMED` | Aprobación independiente del modo live | Condicional | Servidor | Operador | `web/.env` | Functions | Solo producción autorizada | Comercio live cerrado |
| `COMMERCE_RATE_SECRET` | Claves de abuso y firma de tarifas | Condicional | Servidor | Gestor de secretos | `web/.env` | Functions | 32 caracteres o más y diferente por ambiente | Comercio cerrado |
| `COMMERCE_EXPIRY_SECRET` | Secreto del proceso de caducidad | Opcional | Servidor | Gestor de secretos | `web/.env` | Functions | 32 caracteres o más e independiente | Worker de expiración apagado |
| `COMMERCE_TAX_MODE` | Tratamiento autorizado de impuestos | Condicional | Servidor | Revisión fiscal | `web/.env` | Functions | Únicamente `included` | Comercio cerrado |
| `COMMERCE_RESERVATION_MINUTES` | Vigencia de reserva | Opcional | Servidor | Operador | `web/.env` | Functions | Entre 1 y 60 | 20 minutos |
| `COMMERCE_PICKUP_ENABLED` | Habilita recolección | Opcional | Servidor | Operador | `web/.env` | Functions | Condiciones de recolección verificadas | Recolección apagada |
| `COMMERCE_MANUAL_DELIVERY_CENTS` | Costo manual entero MXN | Opcional | Servidor | Operador | `web/.env` | Functions | Omitir para deshabilitar | Entrega manual apagada |
| `MERCADOPAGO_ENVIRONMENT` | Entorno del proveedor | Condicional | Servidor | Mercado Pago | `web/.env` | Functions | `test` o `live`, según modo comercial | Pago externo apagado |
| `MERCADOPAGO_ACCESS_TOKEN` | Token de Checkout Pro | Condicional | Servidor | Credenciales de aplicación Mercado Pago | `web/.env` | Functions | Distinto por ambiente | Pago externo apagado |
| `MERCADOPAGO_MERCHANT_ID` | Vendedor asociado a la operación | Condicional | Servidor | Cuenta vendedora Mercado Pago | `web/.env` | Functions | Vendedor de prueba o real correcto | Pago externo apagado |
| `MERCADOPAGO_WEBHOOK_SECRET` | Firma de eventos de pago | Condicional | Servidor | Webhooks Mercado Pago | `web/.env` | Functions | Secreto de la aplicación por ambiente | Verificación externa apagada |
| `MEDIA_APP_ORIGIN` | Origen confiable para fotos | Condicional | Servidor | Origen autorizado del sitio | `web/.env` | Functions | URL HTTPS o loopback local | Gestión de medios apagada |
| `MEDIA_SUPABASE_URL` | URL Supabase para medios | Condicional | Servidor | Supabase API Settings | `web/.env` | Functions | Proyecto de cada ambiente | Gestión de medios apagada |
| `MEDIA_SUPABASE_PUBLISHABLE_KEY` | Clave que verifica Auth para medios | Condicional | Servidor | Supabase API Keys | `web/.env` | Functions | Publishable de cada ambiente | Gestión de medios apagada |
| `MEDIA_SUPABASE_SERVER_KEY` | Secreto de RPC de medios | Condicional | Servidor | Supabase API Keys | `web/.env` | Functions | Secreto de cada ambiente | Gestión de medios apagada |
| `CLOUDINARY_CLOUD_NAME` | Identificador de la nube | Condicional | Servidor | Cloudinary Console | `web/.env` | Functions | Cuenta y entorno autorizados | Gestión de medios apagada |
| `CLOUDINARY_API_KEY` | ID de credencial de medios | Condicional | Servidor | Cloudinary Console | `web/.env` | Functions | Separar ambientes | Gestión de medios apagada |
| `CLOUDINARY_API_SECRET` | Firma operaciones de medios | Condicional | Servidor | Cloudinary Console | `web/.env` | Functions | Separar ambientes | Gestión de medios apagada |
| `CLOUDINARY_MEDIA_ENV` | Carpeta aislada para medios | Condicional | Servidor | Operador | `web/.env` | Functions | `development`, `staging` o `production` | Gestión de medios apagada sin valor válido |
| `SHIPPING_ENABLED` | Integra paquetería | Opcional | Servidor | Operador | `web/.env` | Functions | Se habilita por ambiente | Entrega manual y recolección según configuración |
| `SHIPPING_PROVIDER` | Adaptador de paquetería | Condicional | Servidor | Operador | `web/.env` | Functions | `mock` local o `skydropx` externo | Sin cotización por API |
| `SHIPPING_ENVIRONMENT` | Modo de paquetería | Condicional | Servidor | Operador | `web/.env` | Functions | Coincide con modo comercial | Sin cotización por API |
| `SHIPPING_PACKAGE_PROFILES` | Peso, dimensiones y Carta Porte por SKU | Condicional | Servidor | Operador de logística | `web/.env` | Functions | Solo medidas autorizadas. Formato en CP-012 | Sin paquetería |
| `SKYDROPX_CLIENT_ID` | ID OAuth | Condicional | Servidor | Skydropx → Conexiones → API | `web/.env` | Functions | Identidad de sandbox o producción | Sin paquetería |
| `SKYDROPX_CLIENT_SECRET` | Secreto OAuth | Condicional | Servidor | Skydropx → Conexiones → API | `web/.env` | Functions | Credencial separada por ambiente | Sin paquetería |
| `SKYDROPX_ORIGIN_JSON` | Domicilio y contacto de origen | Condicional | Servidor | Operador de logística | `web/.env` | Functions | Datos comprobados del remitente | Sin paquetería |
| `SKYDROPX_LABEL_HOSTS` | Hosts adicionales de etiquetas | Opcional | Servidor | Documentación y pruebas de Skydropx | `web/.env` | Functions | Lista exacta de subdominios confirmados | Solo host API del ambiente |
| `NOTIFICATIONS_ENABLED` | Procesamiento de notificaciones | Opcional | Servidor | Operador | `web/.env` | Functions | Separar ambientes y mensajes sintéticos | Worker apagado |
| `NOTIFICATIONS_ENVIRONMENT` | Modo de notificaciones | Condicional | Servidor | Operador | `web/.env` | Functions | Coincide con modo comercial | Worker apagado |
| `EMAIL_PROVIDER` | Adaptador de correo | Condicional | Servidor | Operador | `web/.env` | Functions | `mock` local o `resend` externo | Correo apagado |
| `RESEND_API_KEY` | Acceso a la API de envío | Condicional | Servidor | Resend API Keys | `web/.env` | Functions | Credencial del dominio autorizado | Resend apagado |
| `RESEND_WEBHOOK_SECRET` | Firma de webhooks Svix | Condicional | Servidor | Resend Webhooks | `web/.env` | Functions | Secreto `whsec_` por ambiente | Webhook Resend apagado |
| `EMAIL_FROM` | Remitente autorizado | Condicional | Servidor | Dominio verificado en Resend | `web/.env` | Functions | Dirección comprobada | Resend apagado |
| `EMAIL_REPLY_TO` | Buzón de respuesta | Opcional | Servidor | Operador de atención | `web/.env` | Functions | Solo contacto comprobado | Sin dirección de respuesta personalizada |
| `NOTIFICATION_WORKER_SECRET` | Credencial de invocación del worker | Condicional | Servidor | Gestor de secretos | `web/.env` | Functions | 32–512 caracteres y diferente de otros secretos | Worker apagado |
| `WHATSAPP_ENABLED` | Habilita canal opcional | Opcional | Servidor | Operador | `web/.env` | Functions | Solo con consentimiento y plantillas autorizadas | WhatsApp apagado |
| `WHATSAPP_PROVIDER` | Adaptador WhatsApp | Condicional | Servidor | Operador | `web/.env` | Functions | `mock` local o `meta` externo | WhatsApp apagado |
| `WHATSAPP_ACCESS_TOKEN` | Autentica Graph API | Condicional | Servidor | Meta Business | `web/.env` | Functions | Permisos de mensajería y plantillas del WABA | WhatsApp apagado |
| `WHATSAPP_PHONE_NUMBER_ID` | Número de negocio asociado | Condicional | Servidor | Meta Business | `web/.env` | Functions | Número del ambiente y remitente aprobado | WhatsApp apagado |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Cuenta autorizada | Condicional | Servidor | Meta Business | `web/.env` | Functions | WABA del ambiente | WhatsApp apagado |
| `WHATSAPP_APP_SECRET` | Firma de eventos de Meta | Condicional | Servidor | Panel de la app Meta | `web/.env` | Functions | Secreto de la aplicación | Webhook WhatsApp apagado |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Reto de suscripción | Condicional | Servidor | Gestor de secretos | `web/.env` | Functions | Token independiente de aplicación | Webhook WhatsApp apagado |
| `WHATSAPP_TEMPLATES_JSON` | Mapa de eventos a plantillas autorizadas | Condicional | Servidor | Meta Business Manager | `web/.env` | Functions | Plantillas `UTILITY` es_MX | WhatsApp apagado |
| `BUSINESS_POLICIES_APPROVED` | Aprobación de documentos e identidad | Condicional | Servidor | Titular del comercio | `web/.env` | Build y Functions | Solo con revisión legal y comercial concluida | Borradores y ventas live cerradas |
| `BUSINESS_PROFILE_JSON` | Identidad, contacto y políticas versionadas | Condicional | Servidor | Operador y asesoría legal/fiscal | `web/.env` | Build y Functions | Datos comerciales de publicación autorizada | Borradores y ventas live cerradas |
| `COMMERCE_POLICY_FIXTURE` | Versiones sintéticas para recorrido local | Opcional | Servidor | Runner local | `web/.env` | Solo local | Únicamente loopback y modo local | Sin política sintética |
| `PRIVACY_CONTACT_RETENTION_DAYS` | Umbral autorizado de retiro de contacto | Opcional | Servidor | Operador y revisión legal | `web/.env` | Functions | 1–36 500 días aprobados | Retiro de datos deshabilitado |
| `OPERATIONS_APPROVED` | Configuración operativa revisada | Opcional | Servidor | Titular del comercio | `web/.env` | Functions | Solo tras revisión operativa | Estado de operación pendiente |

Los valores opcionales de ejemplo vacíos se deben omitir cuando la guía lo indique. En particular, una entrega manual requiere un entero explícito en MXN centavos. Los proveedores locales no necesitan credenciales externas. [Envíos](CP012_SHIPPING_SETUP.md) · [Notificaciones](CP013_NOTIFICATION_SETUP.md) · [Dominio](CP014_DOMAIN_SETUP.md) · [Políticas](CP014_PRIVACY_AND_POLICIES.md)
# Variables adicionales de la revisión CP-012–014

Usa la [plantilla consolidada](../web/.env.electroshop.example). Las tres activaciones nuevas tienen valor predeterminado `false`. Configura claves distintas de 32 a 512 caracteres para cada worker y almacénalas en el entorno de Functions. El sitio DEMO funciona con las variables nuevas vacías.

| Variables del servidor | Configuración |
| --- | --- |
| `SHIPPING_PACKAGING_PROFILES` | Arreglo JSON de cajas verificadas. Cada objeto declara `id`, `inner_cm` y `outer_cm` como [largo, ancho, alto], `tare_g`, `max_g` de peso bruto y `package_type` de Carta Porte. Verifica la protección de cada artículo en `SHIPPING_PACKAGE_PROFILES` antes de autorizar el apilado. |
| `SHIPPING_TRACKING_WORKER_ENABLED`, `SHIPPING_TRACKING_WORKER_SECRET` | Invocación protegida de `/.netlify/functions/shipping-tracking-worker`. Hereda proveedor y entorno de la configuración de paquetería. |
| `TRACKING_RECOVERY_ENABLED`, `TRACKING_RECOVERY_KEY`, `TRACKING_RECOVERY_MINUTES`, `TRACKING_RECOVERY_WORKER_SECRET` | Genera una clave independiente de 32 bytes aleatorios en 64 caracteres hexadecimales. La vigencia va de 5 a 30 minutos y el valor predeterminado es 15. El límite fijo es ocho operaciones por IP y tres solicitudes por referencia cada minuto, además de dos minutos entre solicitudes válidas para un mismo pedido. |
| `TRACKING_RECOVERY_MAIL_NO_TRACKING_CONFIRMED` | Cambia a `true` tras comprobar que la cuenta Resend desactiva el seguimiento de aperturas y clics del dominio remitente. El correo de recuperación usa `EMAIL_FROM` y los datos de Resend existentes. Localmente usa `EMAIL_PROVIDER=mock`. |
| `CATALOG_REFRESH_ENABLED`, `CATALOG_REFRESH_SECRET`, `NETLIFY_CATALOG_BUILD_HOOK` | Configura un hook dedicado a la rama de producción con el formato oficial `https://api.netlify.com/build_hooks/<id>`, sin parámetros. El endpoint exige el mismo entorno elegible para indexación que Astro y modo comercial live aprobado. |

Los tres workers reciben `POST` con `Authorization: Bearer <secreto correspondiente>` desde un proceso de confianza. La invocación de recuperación es `/.netlify/functions/tracking-recovery-worker` y la del catálogo es `/.netlify/functions/catalog-refresh`. Conserva las credenciales fuera de las URL, el navegador, los registros y el entorno del build. La revisión local no configura schedulers ni hooks externos. [Operación y contingencias](CP012_014_REVIEW_CORRECTIONS.md)
