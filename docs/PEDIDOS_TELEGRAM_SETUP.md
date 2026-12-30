# Aviso de pedidos por Telegram

El cliente confirma su pedido, la tienda lo registra en Supabase y envía el aviso a Telegram con un botón para escribirle por WhatsApp. El checkout también abre WhatsApp. Si falta configuración o falla el aviso, el pedido sigue por WhatsApp.

## Activación

1. **Base de datos.** Aplica `supabase/migrations/20261229000100_chat_orders.sql` en el proyecto. Puede ejecutarse desde el editor SQL y repetirse sin efecto.
2. **Bot.** En Telegram abre `@BotFather`, envía `/newbot` y guarda el token. Es una contraseña: no lo compartas ni lo subas al repositorio.
3. **Chat.** Envía cualquier mensaje a tu bot. Abre `https://api.telegram.org/bot<TOKEN>/getUpdates` en tu navegador y copia el número de `chat.id`.
4. **Netlify.** En Project configuration → Environment variables agrega, solo para producción y marcadas como secretas:

| Variable | Valor |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Token de BotFather |
| `TELEGRAM_CHAT_ID` | Número del paso 3 |
| `COMMERCE_SUPABASE_SERVER_KEY` | Clave secreta de Supabase, en Settings → API Keys |

5. **Publicación.** Publica de nuevo el sitio y haz un pedido de prueba. El formulario debe pedir teléfono y mostrar **Hacer pedido**.

El origen usa `APP_BASE_URL` o, si falta, `URL` de Netlify. La base usa `COMMERCE_SUPABASE_URL` o `PUBLIC_SUPABASE_URL`, que debe estar disponible para Functions. `COMMERCE_RATE_SECRET` es opcional. Las vistas previas no registran pedidos.

Para apagarlo, elimina `TELEGRAM_BOT_TOKEN` y publica de nuevo.

## Operación

- Precios y nombres salen del catálogo. El pedido no aparta inventario, no cobra y no aparece en administración.
- Límites por minuto: 5 solicitudes por dirección IP y 30 en total. Un pedido puede ser falso: confirma por chat antes de apartar piezas.
- Si Telegram falla, el pedido queda guardado y el aviso se reintenta cuando entra otro pedido, hasta 10 veces.
- Para consultar los pedidos en el editor SQL: `select * from electroshop_private.chat_orders order by created_at desc;`
- La tabla conserva nombre, teléfono, código postal y ciudad. No hay borrado automático: el titular debe aprobar el plazo y el aviso de privacidad antes de activarlo.
