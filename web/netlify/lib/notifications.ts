import { configFrom, Failure, handle, hmacKey, jsonResponse, post, record, rpc, string, uuid, type Config, type Env, type Fetch } from './commerce.ts';
import { notificationCopy, renderNotification, type NotificationChannel, type NotificationJob } from './notification-templates.ts';
import { orderReferencePattern } from '../../src/data/checkout-paths.ts';

export type Outcome = { status: 'accepted'; provider_id: string } |
  { status: 'queued' | 'failed' | 'ambiguous'; failure: 'rate_limited' | 'rejected' | 'response_uncertain' | 'template_unavailable' };
interface Sender { name: 'mock' | 'resend' | 'meta'; send(job: NotificationJob): Promise<Outcome> }
export interface Notifications { config: Config; secret?: string; email?: Sender; whatsapp?: Sender; resendSecret?: string;
  whatsappAccount?: string; whatsappPhone?: string; whatsappSecret?: string; whatsappVerify?: string }
const email = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
export const ambiguous: Outcome = { status: 'ambiguous', failure: 'response_uncertain' };
const refused: Outcome = { status: 'failed', failure: 'rejected' };
const rateLimited: Outcome = { status: 'queued', failure: 'rate_limited' };
const templateMissing: Outcome = { status: 'failed', failure: 'template_unavailable' };

function classification(response: Response): Outcome {
  if (response.status === 429) return rateLimited;
  if ([400, 401, 403, 404, 422].includes(response.status)) return refused;
  return ambiguous;
}

function resend(config: Config, token: string, from: string, replyTo: string | undefined, support: string | undefined, fetcher: Fetch): Sender {
  return {
    name: 'resend', async send(job) {
      if (!email.test(job.recipient)) return refused;
      let content;
      try { content = renderNotification(job, config.origin, support); } catch { return templateMissing; }
      const response = await fetcher('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'Idempotency-Key': 'electroshop/' + job.id },
        body: JSON.stringify({ from, to: [job.recipient], reply_to: replyTo, ...content, tags: [{ name: 'notification', value: job.id }] }),
      });
      if (!response.ok) return classification(response);
      return { status: 'accepted', provider_id: string(record(await response.json()).id, uuid) };
    },
  };
}

function meta(token: string, account: string, phone: string, templates: Record<string, unknown>, fetcher: Fetch): Sender {
  const base = 'https://graph.facebook.com/v27.0/';
  return {
    name: 'meta', async send(job) {
      const name = templates[job.event];
      const recipient = job.recipient.replace(/^\+/, '');
      if (job.version !== 1 || typeof name !== 'string' || !/^[a-z0-9_]{1,150}$/.test(name)) return templateMissing;
      if (!/^[1-9]\d{9,14}$/.test(recipient)) return refused;
      const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
      const query = new URLSearchParams({ name, category: 'UTILITY', language: 'es_MX', status: 'APPROVED', fields: 'name,language,status,category' });
      const approved = await fetcher(base + account + '/message_templates?' + query, { headers, redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!approved.ok) return approved.status === 429 || approved.status >= 500 ? rateLimited : templateMissing;
      const list = record(await approved.json()).data;
      if (!Array.isArray(list) || !list.map(record).some(template => template.name === name && template.language === 'es_MX'
        && template.status === 'APPROVED' && template.category === 'UTILITY')) return templateMissing;
      const response = await fetcher(base + phone + '/messages', {
        method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ messaging_product: 'whatsapp', to: recipient, type: 'template', template: { name, language: { code: 'es_MX' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: string(job.payload.reference, orderReferencePattern) }] }] } }),
      });
      if (!response.ok) return classification(response);
      const messages = record(await response.json()).messages;
      if (!Array.isArray(messages) || messages.length !== 1) return ambiguous;
      return { status: 'accepted', provider_id: string(record(messages[0]).id, /^[A-Za-z0-9._=+:/-]{1,200}$/) };
    },
  };
}

export function notificationsRuntime(env: Env, fetcher: Fetch = fetch): Notifications | undefined {
  const config = configFrom(env, false);
  if (!config || env.NOTIFICATIONS_ENABLED !== 'true' || env.NOTIFICATIONS_ENVIRONMENT !== config.mode) return;
  const secret = env.NOTIFICATION_WORKER_SECRET;
  const result: Notifications = { config, secret: secret && secret.length >= 32 && secret.length <= 512 && secret !== config.rateSecret && secret !== config.expireSecret ? secret : undefined };
  if (config.mode === 'local') {
    const mock = (channel: NotificationChannel): Sender => ({ name: 'mock', async send(job) {
      renderNotification(job, config.origin);
      return { status: 'accepted', provider_id: 'local-' + channel + '-' + job.id };
    } });
    if (env.EMAIL_PROVIDER === 'mock') result.email = mock('email');
    if (env.WHATSAPP_ENABLED === 'true' && env.WHATSAPP_PROVIDER === 'mock') result.whatsapp = mock('whatsapp');
    return result;
  }
  if (env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY?.startsWith('re_') && env.EMAIL_FROM && email.test(env.EMAIL_FROM)
    && (!env.EMAIL_REPLY_TO || email.test(env.EMAIL_REPLY_TO))) {
    result.resendSecret = env.RESEND_WEBHOOK_SECRET;
    result.email = resend(config, env.RESEND_API_KEY, env.EMAIL_FROM, env.EMAIL_REPLY_TO || undefined,
      env.EMAIL_REPLY_TO && email.test(env.EMAIL_REPLY_TO) ? env.EMAIL_REPLY_TO : undefined, fetcher);
  }
  if (env.WHATSAPP_ENABLED === 'true' && env.WHATSAPP_PROVIDER === 'meta' && env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_BUSINESS_ACCOUNT_ID
    && env.WHATSAPP_PHONE_NUMBER_ID && /^\d{5,24}$/.test(env.WHATSAPP_BUSINESS_ACCOUNT_ID) && /^\d{5,24}$/.test(env.WHATSAPP_PHONE_NUMBER_ID)) {
    try {
      const templates = record(JSON.parse(env.WHATSAPP_TEMPLATES_JSON ?? '{}'));
      const entries = Object.entries(templates);
      if (!entries.length || entries.some(([event, name]) => !Object.hasOwn(notificationCopy, event) || typeof name !== 'string' || !/^[a-z0-9_]{1,150}$/.test(name))) return result;
      result.whatsapp = meta(env.WHATSAPP_ACCESS_TOKEN, env.WHATSAPP_BUSINESS_ACCOUNT_ID, env.WHATSAPP_PHONE_NUMBER_ID, templates, fetcher);
      result.whatsappAccount = env.WHATSAPP_BUSINESS_ACCOUNT_ID;
      result.whatsappPhone = env.WHATSAPP_PHONE_NUMBER_ID;
      result.whatsappSecret = env.WHATSAPP_APP_SECRET;
      result.whatsappVerify = env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    } catch { /* Invalid optional template configuration leaves the channel disabled. */ }
  }
  return result;
}

export async function verifyToken(candidate: string, secret: string, keySecret: string) {
  if (candidate.length > 512) return false;
  const key = await hmacKey(keySecret, ['sign', 'verify']);
  const encode = new TextEncoder();
  return crypto.subtle.verify('HMAC', key, await crypto.subtle.sign('HMAC', key, encode.encode(secret)), encode.encode(candidate));
}

export function createNotificationWorker(runtime: Notifications | undefined, fetcher: Fetch = fetch) {
  return (request: Request) => handle(async () => {
    if (!runtime?.secret || (!runtime.email && !runtime.whatsapp)) throw new Failure(503, 'notifications_disabled');
    post(request, runtime.config, false);
    const authorization = request.headers.get('authorization') ?? '';
    if (!authorization.startsWith('Bearer ') || !await verifyToken(authorization.slice(7), runtime.secret, runtime.config.rateSecret)) throw new Failure(401, 'forbidden');
    const stats = { processed: 0 };
    for (const channel of ['email', 'whatsapp'] as const) {
      const provider = runtime[channel];
      if (!provider) continue;
      // Claim one at a time so a terminated serverless invocation leaves at most one uncertain message.
      const lease = crypto.randomUUID();
      const claim = await rpc(runtime.config, 'notification_work', { p_action: 'claim', p_id: null, p_lease: lease, p_channel: channel,
        p_data: { provider: provider.name } }, fetcher);
      if (claim === null) continue;
      const job = record(claim) as unknown as NotificationJob;
      const outcome = await provider.send(job).catch(() => ambiguous);
      await rpc(runtime.config, 'notification_work', { p_action: 'complete', p_id: job.id, p_lease: lease, p_channel: channel,
        p_data: { provider: provider.name, ...outcome } }, fetcher);
      stats.processed++;
    }
    return jsonResponse(stats);
  });
}
