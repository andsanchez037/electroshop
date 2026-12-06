import { configFrom, Failure, handle, jsonResponse, post, record, rpc, string, uuid, type Config, type Env, type Fetch } from './commerce.ts';
import { verifyToken } from './notifications.ts';
import { configuredShippingProvider, evidencePayload } from './shipping.ts';
import { ShippingRateLimited, type ShippingProvider } from './shipping-provider.ts';
import { publicSite } from '../../src/data/business.ts';

type WorkerSecret = 'SHIPPING_TRACKING_WORKER_SECRET' | 'CATALOG_REFRESH_SECRET';
const secrets = ['COMMERCE_RATE_SECRET', 'COMMERCE_EXPIRY_SECRET', 'NOTIFICATION_WORKER_SECRET', 'TRACKING_RECOVERY_WORKER_SECRET',
  'TRACKING_RECOVERY_KEY', 'SHIPPING_TRACKING_WORKER_SECRET', 'CATALOG_REFRESH_SECRET'] as const;

function workerSecret(env: Env, name: WorkerSecret) {
  const secret = env[name];
  if (secret && secret.length >= 32 && secret.length <= 512 && secrets.every(other => other === name || env[other] !== secret)) return secret;
}

async function authorize(request: Request, config: Config, secret: string) {
  post(request, config, false);
  const token = request.headers.get('authorization') ?? '';
  if (!token.startsWith('Bearer ') || !await verifyToken(token.slice(7), secret, config.rateSecret)) throw new Failure(401, 'forbidden');
}

function deadline(fetcher: Fetch, signal: AbortSignal): Fetch {
  return (input, init) => fetcher(input, { ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal });
}

export function shippingTrackingHandler(env: Env, fetcher: Fetch = fetch, localProvider?: ShippingProvider) {
  const config = configFrom(env, false);
  const secret = workerSecret(env, 'SHIPPING_TRACKING_WORKER_SECRET');
  return (request: Request) => handle(async () => {
    if (env.SHIPPING_TRACKING_WORKER_ENABLED !== 'true' || !config || !secret) throw new Failure(503, 'tracking_worker_unavailable');
    await authorize(request, config, secret);
    const timer = AbortSignal.timeout(18_000);
    const transport = deadline(fetcher, timer);
    const provider = config.mode === 'local' && localProvider?.name === 'mock' ? localProvider
      : configuredShippingProvider(env, config.mode, deadline(fetcher, AbortSignal.any([timer, AbortSignal.timeout(11_000)])));
    if (!provider) throw new Failure(503, 'tracking_worker_unavailable');
    const operation = crypto.randomUUID();
    const job = (action: string, order?: string, data?: ReturnType<typeof evidencePayload>, delay?: number) =>
      rpc(config, 'shipping_tracking_job', { p_action: action, p_operation: operation, p_environment: config.mode,
        p_order: order ?? null, p_data: data ?? null, p_delay: delay ?? null }, transport);
    const claim = await job('claim');
    if (claim === null) return jsonResponse({ processed: 0 });
    const item = record(claim);
    const order = string(item.order_id, uuid);
    try {
      const evidence = await provider.lookup(string(item.provider_id, uuid));
      const result = record(await job('complete', order, evidencePayload(evidence)));
      return jsonResponse({ processed: result.updated ? 1 : 0 });
    } catch (error) {
      await job('retry', order, undefined, error instanceof ShippingRateLimited ? error.retrySeconds : undefined);
      return jsonResponse({ processed: 0, deferred: 1 });
    }
  });
}

const netlifyHook = /^https:\/\/api\.netlify\.com\/build_hooks\/[a-zA-Z0-9]{10,100}$/;

export function catalogRefreshHandler(env: Env, fetcher: Fetch = fetch, mockBuild?: () => Promise<boolean>) {
  const config = configFrom(env, false);
  const secret = workerSecret(env, 'CATALOG_REFRESH_SECRET');
  const url = env.NETLIFY_CATALOG_BUILD_HOOK ?? '';
  const eligible = config?.mode === 'local' ? Boolean(mockBuild)
    : config?.mode === 'live' && publicSite(env).index && netlifyHook.test(url);
  return (request: Request) => handle(async () => {
    if (env.CATALOG_REFRESH_ENABLED !== 'true' || !config || !secret || !eligible) throw new Failure(503, 'catalog_refresh_unavailable');
    await authorize(request, config, secret);
    const transport = deadline(fetcher, AbortSignal.timeout(18_000));
    const operation = crypto.randomUUID();
    const job = (action: string) => rpc(config, 'catalog_refresh_job', { p_action: action, p_operation: operation }, transport);
    const result = record(await job('claim'));
    if (result.state !== 'claimed') return jsonResponse(result);
    let submitted = false;
    try {
      submitted = config.mode === 'local' ? await mockBuild!()
        : (await transport(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000) })).ok;
    } catch { /* The attempt retains its cooldown when delivery is uncertain. */ }
    return jsonResponse(await job(submitted ? 'submitted' : 'failed'), submitted ? 202 : 503);
  });
}
