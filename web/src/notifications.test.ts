// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { configFrom } from '../netlify/lib/commerce';
import { createNotificationWorker, notificationsRuntime } from '../netlify/lib/notifications';
import { createResendWebhook } from '../netlify/lib/notification-webhooks';
import { renderNotification, type NotificationJob } from '../netlify/lib/notification-templates';

const fixture = { COMMERCIAL_CHECKOUT_MODE: 'local', APP_BASE_URL: 'http://127.0.0.1:4321', COMMERCE_SUPABASE_URL: 'http://127.0.0.1:54321',
  COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'public-fixture', COMMERCE_SUPABASE_SERVER_KEY: 'server-fixture',
  COMMERCE_RATE_SECRET: 'synthetic-rate-fixture-value-only', COMMERCE_PICKUP_ENABLED: 'true', COMMERCE_TAX_MODE: 'included',
  NOTIFICATIONS_ENABLED: 'true', NOTIFICATIONS_ENVIRONMENT: 'local', EMAIL_PROVIDER: 'mock', NOTIFICATION_WORKER_SECRET: 'synthetic-worker-fixture-value-only' };
const job: NotificationJob = { id: '901f4f02-8c3f-4bef-8202-60e9373940a4', event: 'tracking_available', version: 1, recipient: 'buyer@example.invalid',
  payload: { reference: 'ES-A000000000000001', total_cents: 100, tracking: '<img onerror="fixture">' } };
const post = (key = fixture.NOTIFICATION_WORKER_SECRET) => new Request(fixture.APP_BASE_URL, { method: 'POST', headers: { authorization: 'Bearer ' + key } });

describe('transactional notifications', () => {
  it('escapes dynamic HTML and omits the recipient and private capability', () => {
    const token = 'a'.repeat(64);
    const output = renderNotification({ ...job, payload: { ...job.payload, token } }, fixture.APP_BASE_URL);
    expect(output.html).toContain('&lt;img onerror=&quot;fixture&quot;&gt;');
    expect(output.html).not.toContain('<img');
    expect(JSON.stringify(output)).not.toContain(token);
    expect(output.html).not.toContain(job.recipient);
    expect(output.text).toContain('ES-A000000000000001');
  });

  it('requires a loopback environment for mocks and leaves disabled providers uncalled', async () => {
    const fetcher = vi.fn<typeof fetch>();
    expect(notificationsRuntime({ ...fixture, NOTIFICATIONS_ENVIRONMENT: 'test' }, fetcher)).toBeUndefined();
    expect(notificationsRuntime({ ...fixture, NOTIFICATIONS_ENABLED: 'false' }, fetcher)).toBeUndefined();
    const missing = notificationsRuntime({ ...fixture, EMAIL_PROVIDER: 'resend' }, fetcher);
    expect((await createNotificationWorker(missing, fetcher)(post())).status).toBe(503);
    expect((await createNotificationWorker(notificationsRuntime(fixture, fetcher), fetcher)(post('bad'))).status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('claims and completes a mock event through the worker without exposing a recipient', async () => {
    const database = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const args = JSON.parse(String(init?.body));
      return Response.json(args.p_action === 'claim' ? job : { status: 'accepted' });
    });
    const response = await createNotificationWorker(notificationsRuntime(fixture), database)(post());
    expect(await response.json()).toEqual({ processed: 1 });
    expect(database).toHaveBeenCalledTimes(2);
    const attempts = database.mock.calls.map(([, args]) => JSON.parse(String(args?.body)));
    expect(attempts[1].p_lease).toBe(attempts[0].p_lease);
    expect(attempts[1].p_data).toEqual({ provider: 'mock', status: 'accepted', provider_id: 'local-email-' + job.id });
    expect(JSON.stringify(attempts)).not.toContain(job.recipient);
  });

  it('binds Resend to the configured account and treats transport errors as ambiguous', async () => {
    const env = { ...fixture, COMMERCIAL_CHECKOUT_MODE: 'test', NOTIFICATIONS_ENVIRONMENT: 'test',
      APP_BASE_URL: 'https://staging.example.invalid', COMMERCE_SUPABASE_URL: 'https://db.example.invalid',
      EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'mail@example.invalid', RESEND_API_KEY: 're_fixture' };
    const provider = vi.fn<typeof fetch>().mockRejectedValue(new Error('synthetic uncertain transport'));
    const database = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => Response.json(JSON.parse(String(init?.body)).p_action === 'claim' ? job : {}));
    const response = await createNotificationWorker(notificationsRuntime(env, provider), database)(post());
    expect(response.status).toBe(200);
    expect(provider.mock.calls[0]?.[0]).toBe('https://api.resend.com/emails');
    expect(new Headers(provider.mock.calls[0]?.[1]?.headers).get('idempotency-key')).toBe('electroshop/' + job.id);
    expect(JSON.parse(String(database.mock.calls[1]?.[1]?.body)).p_data).toEqual({ provider: 'resend', status: 'ambiguous', failure: 'response_uncertain' });
  });

  it('verifies Resend body bytes and timestamp before forwarding only the allowed event projection', async () => {
    const now = Date.now();
    const secret = 'synthetic-webhook-secret-for-unit-testing';
    const id = 'msg_synthetic';
    const message = 'a26b1a62-e456-4f57-b093-4aa5d00b20ee';
    const raw = JSON.stringify({ type: 'email.delivered', created_at: new Date(now).toISOString(), data: { email_id: message,
      to: [job.recipient], subject: 'Privado', tags: { notification: job.id } } });
    const database = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(true));
    const webhook = createResendWebhook({ config: configFrom(fixture, false)!, resendSecret: 'whsec_' + btoa(secret),
      email: { name: 'resend', send: vi.fn() } }, database, () => now);
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const request = async (seconds: number, body = raw, correct = true) => {
      const stamp = String(Math.floor(now / 1000) + seconds);
      const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(id + '.' + stamp + '.' + (correct ? body : raw)));
      const mac = btoa(String.fromCharCode(...new Uint8Array(bytes)));
      return new Request(fixture.APP_BASE_URL, { method: 'POST', body, headers: { 'svix-id': id, 'svix-timestamp': stamp, 'svix-signature': 'v1,' + mac } });
    };
    expect((await webhook(await request(-600))).status).toBe(401);
    expect((await webhook(await request(0, raw + ' ', false))).status).toBe(401);
    expect(database).not.toHaveBeenCalled();
    const response = await webhook(await request(0));
    expect(database).toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(JSON.parse(String(database.mock.calls[0]?.[1]?.body))).toMatchObject({ p_event: id, p_message: message, p_notification: job.id, p_status: 'delivered' });
    expect(String(database.mock.calls[0]?.[1]?.body)).not.toContain(job.recipient);
  });
});
