import { runtime } from '../lib/commerce.ts';
import { notificationsRuntime } from '../lib/notifications.ts';
import { createResendWebhook } from '../lib/notification-webhooks.ts';

export default createResendWebhook(notificationsRuntime(runtime.process?.env ?? {}));
