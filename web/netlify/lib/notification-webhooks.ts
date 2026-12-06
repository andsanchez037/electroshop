import { Failure, handle, jsonResponse, post, record, rpc, string, uuid, hex, type Fetch, type Json } from './commerce.ts';
import { verifyToken, type Notifications } from './notifications.ts';

const utf8 = new TextEncoder();
const safeID = /^[A-Za-z0-9._=+:/-]{1,200}$/;
type Delivery = 'accepted' | 'delivered' | 'bounced' | 'failed';
const resendEvents: Record<string, Delivery> = { 'email.sent': 'accepted', 'email.delivered': 'delivered', 'email.bounced': 'bounced',
  'email.failed': 'failed', 'email.suppressed': 'failed', 'email.complained': 'failed' };
const metaEvents: Record<string, Delivery> = { sent: 'accepted', delivered: 'delivered', read: 'delivered', failed: 'failed' };

async function bytes(request: Request, max: number) {
  if (Number(request.headers.get('content-length')) > max) throw new Failure(413, 'request_too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new Failure(400, 'invalid_input');
  const result = new Uint8Array(max);
  let offset = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) return result.slice(0, offset);
      if (part.value.length > max - offset) { void reader.cancel().catch(() => undefined); throw new Failure(413, 'request_too_large'); }
      result.set(part.value, offset);
      offset += part.value.length;
    }
  } finally { reader.releaseLock(); }
}

async function signature(secret: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>, mac: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, mac, data);
}
const base64 = (s: string) => Uint8Array.from(atob(s), value => value.charCodeAt(0));
const badSignature = () => new Failure(401, 'invalid_signature');

async function verifiedResend(request: Request, secret: string, raw: Uint8Array<ArrayBuffer>, now: number) {
  const id = string(request.headers.get('svix-id'), /^[A-Za-z0-9_-]{1,100}$/);
  const timestamp = string(request.headers.get('svix-timestamp'), /^\d{10}$/);
  const signatures = request.headers.get('svix-signature') ?? '';
  if (Math.abs(now - Number(timestamp) * 1000) > 300_000 || signatures.length > 512 || !/^whsec_[A-Za-z0-9+/]+=*$/.test(secret)) throw badSignature();
  const prefix = utf8.encode(id + '.' + timestamp + '.');
  const signed = new Uint8Array(prefix.length + raw.length);
  signed.set(prefix);
  signed.set(raw, prefix.length);
  for (const envelope of signatures.split(' ')) {
    if (!/^v1,[A-Za-z0-9+/]{43}=$/.test(envelope)) continue;
    if (await signature(base64(secret.slice(6)), signed, base64(envelope.slice(3)))) return id;
  }
  throw badSignature();
}

function readJson(raw: Uint8Array<ArrayBuffer>) {
  try { return record(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))); }
  catch { throw new Failure(400, 'invalid_input'); }
}

function apply(runtime: Notifications, provider: 'resend' | 'meta', id: string, message: string, status: Delivery, observed: number, task: unknown, fetcher: Fetch) {
  if (!Number.isFinite(observed)) throw new Failure(400, 'invalid_input');
  return rpc(runtime.config, 'notification_webhook', {
    p_provider: provider, p_event: id, p_message: message, p_status: status, p_observed: new Date(observed).toISOString(),
    p_notification: typeof task === 'string' && uuid.test(task) ? task : null,
  }, fetcher);
}

export function createResendWebhook(runtime: Notifications | undefined, fetcher: Fetch = fetch, clock = Date.now) {
  return (request: Request) => handle(async () => {
    if (!runtime?.resendSecret || runtime.email?.name !== 'resend') throw new Failure(503, 'notifications_disabled');
    post(request, runtime.config, false);
    const raw = await bytes(request, 32_000);
    const id = await verifiedResend(request, runtime.resendSecret, raw, clock()).catch(() => { throw badSignature(); });
    const event = readJson(raw);
    const type = String(event.type);
    if (!Object.hasOwn(resendEvents, type)) return jsonResponse({ received: true });
    const details = record(event.data);
    const tags = details.tags ? record(details.tags) : {};
    await apply(runtime, 'resend', id, string(details.email_id, uuid), resendEvents[type]!, Date.parse(String(event.created_at)), tags.notification, fetcher);
    return jsonResponse({ received: true });
  });
}

const array = (value: unknown): Json[] => Array.isArray(value) ? value.map(record) : [];

export function createWhatsAppWebhook(runtime: Notifications | undefined, fetcher: Fetch = fetch) {
  return (request: Request) => handle(async () => {
    if (!runtime?.whatsappSecret || !runtime.whatsappVerify || runtime.whatsapp?.name !== 'meta') throw new Failure(503, 'notifications_disabled');
    if (request.method === 'GET') {
      const params = new URL(request.url).searchParams;
      const challenge = params.get('hub.challenge') ?? '';
      if (params.get('hub.mode') !== 'subscribe' || !/^\d{1,64}$/.test(challenge)
        || !await verifyToken(params.get('hub.verify_token') ?? '', runtime.whatsappVerify, runtime.config.rateSecret)) throw badSignature();
      return new Response(challenge, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-type': 'text/plain' } });
    }
    post(request, runtime.config, false);
    const raw = await bytes(request, 96_000);
    const header = request.headers.get('x-hub-signature-256') ?? '';
    if (!/^sha256=[a-f0-9]{64}$/.test(header) || !await signature(utf8.encode(runtime.whatsappSecret), raw,
      Uint8Array.from(header.slice(7).match(/../g) ?? [], value => Number.parseInt(value, 16)))) throw badSignature();
    const event = readJson(raw);
    if (event.object !== 'whatsapp_business_account') return jsonResponse({ received: true });
    const statuses = array(event.entry).filter(entry => entry.id === runtime.whatsappAccount)
      .flatMap(entry => array(entry.changes)).filter(change => change.field === 'messages')
      .map(change => record(change.value)).filter(value => record(value.metadata).phone_number_id === runtime.whatsappPhone)
      .flatMap(value => array(value.statuses));
    // Bound per-invocation work. Meta can replay a failed delivery with the same identities.
    if (statuses.length > 50) throw new Failure(413, 'request_too_large');
    for (const eventStatus of statuses) {
      const type = String(eventStatus.status);
      if (!Object.hasOwn(metaEvents, type)) continue;
      const id = string(eventStatus.id, safeID);
      const timestamp = string(eventStatus.timestamp, /^\d{10}$/);
      const key = hex(await crypto.subtle.digest('SHA-256', utf8.encode(id + ':' + type + ':' + timestamp)));
      await apply(runtime, 'meta', key, id, metaEvents[type]!, Number(timestamp) * 1000, null, fetcher);
    }
    return jsonResponse({ received: true });
  });
}
