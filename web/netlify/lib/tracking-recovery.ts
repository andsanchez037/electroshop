import { body, configFrom, Failure, handle, hex, jsonResponse, post, rate, record, rpc, string, tokenPattern, uuid,
  type Config, type Context, type Env, type Fetch } from './commerce.ts';
import { orderReferencePattern } from '../../src/data/checkout-paths.ts';
import { verifyToken } from './notifications.ts';

const encoder = new TextEncoder();
const emailPattern = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const fromHex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], pair => Number.parseInt(pair, 16));
const hash = async (token: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
type Send = (id: string, recipient: string, link: string) => Promise<boolean>;
export interface RecoveryRuntime { config: Config; encryption: string; secret: string; ttl: number; send: Send }

export function recoveryRuntime(env: Env, fetcher: Fetch = fetch): RecoveryRuntime | undefined {
  const config = configFrom(env, false);
  const encryption = env.TRACKING_RECOVERY_KEY;
  const secret = env.TRACKING_RECOVERY_WORKER_SECRET;
  const ttl = Number(env.TRACKING_RECOVERY_MINUTES ?? 15);
  if (!config || env.TRACKING_RECOVERY_ENABLED !== 'true' || !encryption || !tokenPattern.test(encryption) || !secret
    || secret.length < 32 || secret.length > 512 || [config.rateSecret, config.expireSecret, encryption,
      env.NOTIFICATION_WORKER_SECRET, env.SHIPPING_TRACKING_WORKER_SECRET, env.CATALOG_REFRESH_SECRET].includes(secret)
    || [config.rateSecret, config.expireSecret, env.NOTIFICATION_WORKER_SECRET].includes(encryption)
    || !Number.isInteger(ttl) || ttl < 5 || ttl > 30) return;
  if (config.mode === 'local' && env.EMAIL_PROVIDER === 'mock') return { config, encryption, secret, ttl, send: async () => true };
  const apiKey = env.RESEND_API_KEY;
  const sender = env.EMAIL_FROM;
  if (config.mode === 'local' || env.EMAIL_PROVIDER !== 'resend' || env.TRACKING_RECOVERY_MAIL_NO_TRACKING_CONFIRMED !== 'true'
    || !apiKey?.startsWith('re_') || !sender || !emailPattern.test(sender)) return;
  return { config, encryption, secret, ttl, send: async (id, recipient, link) => {
    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json', 'Idempotency-Key': 'tracking-recovery/' + id },
      body: JSON.stringify({ from: sender, to: [recipient], subject: 'Recupera el seguimiento de tu pedido · Electro Shop',
        text: `Abre el enlace y confirma la recuperación. Vence en ${ttl} minutos.\n${link}\nSi no lo solicitaste, ignora este mensaje.` }),
    });
    return response.ok;
  } };
}

function recoveryKey(runtime: RecoveryRuntime) {
  return crypto.subtle.importKey('raw', fromHex(runtime.encryption), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function seal(runtime: RecoveryRuntime, id: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode('tracking-recovery:' + id) },
    await recoveryKey(runtime), encoder.encode(token));
  return hex(iv.buffer) + hex(ciphertext);
}

export function trackingRecoveryHandler(runtime: RecoveryRuntime | undefined, fetcher: Fetch = fetch) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (!runtime) throw new Failure(503, 'recovery_unavailable');
    const { config } = runtime;
    post(request, config);
    await rate(config, context, 'tracking_recovery_ip', 8, fetcher);
    const input = await body(request, 1024);
    if (input.action === 'request') {
      const reference = string(input.reference, orderReferencePattern);
      const recipient = string(input.email, emailPattern).toLowerCase();
      if (recipient.length > 254) throw new Failure(400, 'invalid_input');
      await rate(config, { ip: reference }, 'tracking_recovery_order', 3, fetcher);
      const token = randomToken();
      const id = crypto.randomUUID();
      await rpc(config, 'tracking_recovery_issue', { p_id: id, p_reference: reference, p_email: recipient,
        p_hash: await hash(token), p_sealed: await seal(runtime, id, token), p_minutes: runtime.ttl }, fetcher);
      return jsonResponse({ requested: true }, 202);
    }
    if (input.action !== 'redeem') throw new Failure(400, 'invalid_input');
    const token = randomToken();
    const accepted = await rpc(config, 'tracking_recovery_redeem', {
      p_hash: await hash(string(input.token, tokenPattern)), p_view_hash: await hash(token),
    }, fetcher);
    if (accepted !== true) throw new Failure(404, 'not_found');
    return jsonResponse({ token });
  });
}

export function trackingRecoveryWorker(runtime: RecoveryRuntime | undefined, fetcher: Fetch = fetch) {
  return (request: Request) => handle(async () => {
    if (!runtime) throw new Failure(503, 'recovery_unavailable');
    post(request, runtime.config, false);
    const bearer = request.headers.get('authorization') ?? '';
    if (!bearer.startsWith('Bearer ') || !await verifyToken(bearer.slice(7), runtime.secret, runtime.config.rateSecret)) throw new Failure(401, 'forbidden');
    const claim = await rpc(runtime.config, 'tracking_recovery_mail_claim', {}, fetcher);
    if (claim === null) return jsonResponse({ processed: 0 });
    const job = record(claim);
    const id = string(job.id, uuid);
    const sealed = fromHex(string(job.sealed, /^[a-f0-9]{184}$/));
    const token = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12),
      additionalData: encoder.encode('tracking-recovery:' + id) }, await recoveryKey(runtime), sealed.slice(12)));
    const link = new URL('/pedido/recuperar/', runtime.config.origin);
    link.hash = string(token, tokenPattern);
    if (!await runtime.send(id, string(job.recipient, emailPattern), link.href)) throw new Failure(503, 'recovery_delivery_failed');
    return jsonResponse({ processed: 1 });
  });
}
