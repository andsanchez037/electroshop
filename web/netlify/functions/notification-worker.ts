import { runtime } from '../lib/commerce.ts';
import { createNotificationWorker, notificationsRuntime } from '../lib/notifications.ts';

export default createNotificationWorker(notificationsRuntime(runtime.process?.env ?? {}));
