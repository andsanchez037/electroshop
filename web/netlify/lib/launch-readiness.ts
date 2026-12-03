import { businessProfile, trustedOrigin } from '../../src/data/business.ts';
import { record, type Config, type Env } from './commerce.ts';
import type { PaymentRuntime } from './checkout-pro.ts';
import type { ShippingRuntime } from './shipping.ts';
import { notificationsRuntime } from './notifications.ts';

export function retentionDays(env: Env) {
  const raw = env.PRIVACY_CONTACT_RETENTION_DAYS;
  if (!raw || !/^\d{1,5}$/.test(raw)) return null;
  const days = Number(raw);
  return days >= 1 && days <= 36500 ? days : null;
}

export function launchReadiness(database: unknown, env: Env, config: Config, payment: PaymentRuntime | undefined, shipping: ShippingRuntime | undefined) {
  const data = record(database);
  const stats = typeof data.verified === 'number' ? data.verified : 0;
  const profile = businessProfile(env);
  const notices = notificationsRuntime(env);
  const local = record(data.local);
  const external = record(data.external);
  const origin = trustedOrigin(env.PUBLIC_SITE_URL);
  const counts = { catalog: stats, prices: data.prices, inventory: data.inventory, photos: data.photos };
  const checks = {
    catalog: stats > 0, prices: stats > 0 && data.prices === stats, inventory: stats > 0 && data.inventory === stats,
    photos: stats > 0 && data.photos === stats, payment: Boolean(payment),
    shipping: Boolean(shipping || config.pricing.pickup || config.pricing.delivery_cents !== undefined),
    notifications: Boolean(notices?.secret && notices.email), identity: Boolean(profile), support: Boolean(profile?.supportEmail && profile.supportPhone),
    policies: Boolean(profile), privacy: Boolean(profile?.privacyEmail), domain: Boolean(origin && origin === config.origin),
    operations: env.OPERATIONS_APPROVED === 'true' && retentionDays(env) !== null,
  };
  return { checks: Object.entries(checks).map(([key, configured]) => ({ key, configured,
    local: config.mode === 'local' && local[key] === true, external: config.mode === 'live' && configured && external[key] === true,
    count: key in counts ? counts[key as keyof typeof counts] : undefined })), reference: data.reference,
    checkoutEnabled: Boolean(payment?.enabled), retentionConfigured: retentionDays(env) !== null };
}
