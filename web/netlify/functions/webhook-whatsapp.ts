import { runtime } from '../lib/commerce.ts';
import { notificationsRuntime } from '../lib/notifications.ts';
import { createWhatsAppWebhook } from '../lib/notification-webhooks.ts';

export default createWhatsAppWebhook(notificationsRuntime(runtime.process?.env ?? {}));
