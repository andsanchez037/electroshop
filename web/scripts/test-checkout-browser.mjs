import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';
import { randomUUID, randomBytes, createHmac } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import assert from 'node:assert/strict';
import process from 'node:process';
import { isLocalDocker } from './db-test-results.mjs';
import { adminRequest, setupAdminFixture, createVerifiedInventory, verifyAdminFlow } from './commercial-admin-browser.mjs';
import { createCommercialAdminHandler } from '../netlify/lib/commercial-admin.ts';
import { configFrom, createCheckoutHandler, createStockHandler, createExpiryHandler } from '../netlify/lib/commerce.ts';
import { createPaymentHandler, createWebhookHandler } from '../netlify/lib/checkout-pro.ts';
import { shippingRuntime } from '../netlify/lib/shipping.ts';
import { createNotificationWorker, notificationsRuntime } from '../netlify/lib/notifications.ts';
import { policyRuntime } from '../netlify/lib/policy-evidence.ts';
import { recoveryRuntime, trackingRecoveryHandler, trackingRecoveryWorker } from '../netlify/lib/tracking-recovery.ts';
import { shippingTrackingHandler } from '../netlify/lib/review-workers.ts';
import { ShipmentRejected, ShippingRateLimited } from '../netlify/lib/shipping-provider.ts';

const root = fileURLToPath(new globalThis.URL('../', import.meta.url));
const repo = resolve(root, '..');
const flags = new Set(process.argv.slice(2));
const shipping = flags.has('--shipping');
const notifications = flags.has('--notifications');
const launch = flags.has('--launch');
const corrections = flags.has('--corrections');
const trackingRace = flags.has('--tracking-race');
const full = flags.has('--admin');
const screenshots = !flags.has('--no-screenshots');
assert.ok([...flags].every(flag => ['--admin','--shipping','--notifications','--launch','--corrections','--tracking-race','--no-screenshots'].includes(flag))
  && (!shipping || full) && (!notifications || shipping) && (!launch || notifications) && (!corrections || launch) && (!trackingRace || corrections));
const project = shipping ? 'electroshop-cp012-qa' : 'electroshop-local';
const workdir = shipping ? resolve(root, 'node_modules/.cache', project) : repo;
const container = 'supabase_db_' + project;
const run = (name, args, input) => spawnSync(name, args, {
  cwd: root, input, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024,
});
const sql = (statement) => {
  const result = run('docker', ['exec', '-i', container, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], statement);
  if (result.status !== 0) throw new Error('Synthetic SQL failed; output withheld.');
  return result.stdout.trim();
};
const docker = run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
assert.ok(isLocalDocker(process.env.DOCKER_HOST || docker.stdout?.trim() || ''));
assert.equal(run('docker', ['inspect', '--format', '{{ index .Config.Labels "com.supabase.cli.project" }}', container]).stdout.trim(), project);
const local = run('supabase', ['status', '--workdir', workdir, '-o', 'json']);
assert.equal(local.status, 0, 'Start the local Supabase stack.');
const keys = JSON.parse(local.stdout);
assert.equal(keys.API_URL, 'http://127.0.0.1:' + (shipping ? '55421' : '54321'));
assert.ok(keys.PUBLISHABLE_KEY && (keys.SECRET_KEY || keys.SERVICE_ROLE_KEY));
const cache = resolve(root, 'node_modules', '.cache');
mkdirSync(cache, { recursive: true });
const out = mkdtempSync(join(cache, 'commercial-smoke-'));
const publicEnv = {
  ...process.env, PUBLIC_CATALOG_MODE: 'supabase', PUBLIC_SUPABASE_URL: keys.API_URL,
  PUBLIC_SUPABASE_PUBLISHABLE_KEY: keys.PUBLISHABLE_KEY, ASTRO_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1',
};
const actual = spawnSync(process.execPath, [resolve(root, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', out],
  { cwd: root, env: publicEnv, encoding: 'utf8', windowsHide: true, timeout: 60000 });
assert.equal(actual.status, 0, 'Loopback Supabase browser build failed.');
const site = 'http://127.0.0.1:4331';
const commerceEnv = {
  COMMERCIAL_CHECKOUT_MODE: 'local', COMMERCIAL_CHECKOUT_ENABLED: 'true', APP_BASE_URL: site,
  COMMERCE_SUPABASE_URL: keys.API_URL, COMMERCE_SUPABASE_PUBLISHABLE_KEY: keys.PUBLISHABLE_KEY,
  COMMERCE_SUPABASE_SERVER_KEY: keys.SECRET_KEY || keys.SERVICE_ROLE_KEY, COMMERCE_RATE_SECRET: randomBytes(32).toString('hex'),
  COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true', COMMERCE_MANUAL_DELIVERY_CENTS: '7500',
  COMMERCE_EXPIRY_SECRET: randomBytes(32).toString('hex'),
};
const cfg = configFrom(commerceEnv);
assert.ok(cfg);
const preferenceOrders = new Map();
const observations = new Map();
const policies = launch ? policyRuntime({ COMMERCE_POLICY_FIXTURE: 'true' }, cfg) : undefined;
const acceptance = policies ? { terms: true, privacy: true, marketing: false, versions: policies.set.versions } : undefined;
const tag = randomUUID();
const sku = 'QA-COMMERCE-' + tag.slice(0, 8).toUpperCase();
const shippingEnv = { SHIPPING_ENABLED: 'true', SHIPPING_ENVIRONMENT: 'local', SHIPPING_PROVIDER: 'mock',
  SHIPPING_PACKAGE_PROFILES: JSON.stringify({ [sku]: { weight_g: 850, length_cm: 18, width_cm: 12, height_cm: 9, consignment_note: '11111111', package_type: '4G' } }),
  ...(corrections && { SHIPPING_PACKAGING_PROFILES: JSON.stringify([{ id: 'qa', inner_cm: [20,14,20], outer_cm: [22,16,22],
    tare_g: 300, max_g: 5000, package_type: '4G' }]) }),
};
const logistics = shipping ? shippingRuntime(shippingEnv, cfg.mode) : undefined;
let createCalls = 0;
let lookupControl;
if (corrections) {
  const create = logistics.provider.create;
  const lookup = logistics.provider.lookup;
  logistics.provider.lookup = async (...args) => {
    if (lookupControl) return lookupControl(...args);
    await new Promise(done => globalThis.setTimeout(done, 250));
    return lookup(...args);
  };
  logistics.provider.create = async (...args) => {
    if (++createCalls === 1) throw new ShipmentRejected('not_submitted');
    await new Promise(done => globalThis.setTimeout(done, 250));
    return create(...args);
  };
}
const checkoutRuntime = {
  config: cfg, enabled: true, shipping: logistics, policies, webhookSecret: randomBytes(32).toString('hex'),
  provider: {
    name: 'mock',
    async create(order) {
      assert.ok(!preferenceOrders.has(order.reference), 'Duplicate preference creation');
      const record = { id: randomUUID(), url: site + '/pedido/retorno/?status=approved&orden=' + order.reference };
      preferenceOrders.set(order.reference, { ...record, order });
      return record;
    },
    async recover(order) { return preferenceOrders.get(order.reference); },
    async payment(id) {
      const payment = observations.get(id);
      if (!payment) throw new Error('Unknown mock payment');
      const attempt = preferenceOrders.get(payment.reference);
      return { preference: attempt?.id ?? null, merchantReference: payment.reference, merchantOrder: id, currency: 'MXN', ...payment };
    },
    redirect(url, id) { assert.ok([...preferenceOrders.values()].some(record => record.id === id && record.url === url)); return url; },
  },
};
function requestJson(path, body, authorization) {
  const payload = path === 'crear-pago' && body.action === 'start' && acceptance && !Object.hasOwn(body, 'policy') ? { ...body, policy: acceptance } : body;
  return globalThis.fetch(site + '/.netlify/functions/' + path, {
    method: 'POST', headers: { origin: site, 'content-type': 'application/json', 'x-fixture-client': 'direct', ...(authorization && { authorization }) },
    body: JSON.stringify(payload),
  });
}
function paymentNotification(id) {
  const stamp = String(Date.now());
  const requestId = 'synthetic-' + randomUUID();
  const manifest = 'id:' + id + ';request-id:' + requestId + ';ts:' + stamp + ';';
  const signature = createHmac('sha256', checkoutRuntime.webhookSecret).update(manifest).digest('hex');
  return () => globalThis.fetch(site + '/.netlify/functions/webhook-mp?data.id=' + id + '&type=payment', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-request-id': requestId, 'x-signature': 'ts=' + stamp + ',v1=' + signature },
    body: JSON.stringify({ type: 'payment', data: { id } }),
  });
}

const checkout = createCheckoutHandler(cfg, globalThis.fetch, true, logistics, false, policies?.set);
const workerToken = randomBytes(32).toString('hex');
const notificationWorker = notifications ? createNotificationWorker(notificationsRuntime({
  COMMERCIAL_CHECKOUT_MODE: 'local', APP_BASE_URL: site, COMMERCE_SUPABASE_URL: keys.API_URL,
  COMMERCE_SUPABASE_PUBLISHABLE_KEY: keys.PUBLISHABLE_KEY, COMMERCE_SUPABASE_SERVER_KEY: keys.SECRET_KEY || keys.SERVICE_ROLE_KEY,
  COMMERCE_RATE_SECRET: cfg.rateSecret, COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true',
  NOTIFICATIONS_ENABLED: 'true', NOTIFICATIONS_ENVIRONMENT: 'local', EMAIL_PROVIDER: 'mock', NOTIFICATION_WORKER_SECRET: workerToken,
})) : undefined;
const mailSecret = randomBytes(32).toString('hex');
const trackingSecret = randomBytes(32).toString('hex');
const recovery = corrections ? recoveryRuntime({ ...commerceEnv, TRACKING_RECOVERY_ENABLED: 'true',
  TRACKING_RECOVERY_KEY: randomBytes(32).toString('hex'), TRACKING_RECOVERY_WORKER_SECRET: mailSecret, EMAIL_PROVIDER: 'mock' }) : undefined;
let recoveryLink;
if (recovery) recovery.send = async (_id, _recipient, link) => { recoveryLink = link; return true; };
const recoveryRequest = corrections ? trackingRecoveryHandler(recovery) : undefined;
const recoveryMail = corrections ? trackingRecoveryWorker(recovery) : undefined;
const trackingWorker = corrections ? shippingTrackingHandler({ ...commerceEnv, ...shippingEnv,
  SHIPPING_TRACKING_WORKER_ENABLED: 'true', SHIPPING_TRACKING_WORKER_SECRET: trackingSecret }, globalThis.fetch,
  trackingRace ? logistics.provider : undefined) : undefined;
const pay = createPaymentHandler(checkoutRuntime);
const webhook = createWebhookHandler(checkoutRuntime);
const administer = createCommercialAdminHandler(cfg, checkoutRuntime, globalThis.fetch, logistics, launch ? {} : undefined);
const stock = createStockHandler(cfg);
const expire = createExpiryHandler(cfg);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer(async (incoming, res) => {
  try {
    const url = new globalThis.URL(incoming.url, site);
    const handler = url.pathname === '/commerce-settings.json' || url.pathname.endsWith('/commercial-checkout') ? checkout
      : url.pathname.endsWith('/crear-pago') ? pay : url.pathname.endsWith('/webhook-mp') ? webhook : url.pathname.endsWith('/commercial-admin') ? administer
        : url.pathname.endsWith('/commercial-stock') ? stock : url.pathname.endsWith('/commercial-expire') ? expire
          : url.pathname.endsWith('/notification-worker') ? notificationWorker
            : url.pathname.endsWith('/tracking-recovery') ? recoveryRequest : url.pathname.endsWith('/tracking-recovery-worker') ? recoveryMail
              : url.pathname.endsWith('/shipping-tracking-worker') ? trackingWorker : undefined;
    if (handler) {
      const chunks = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const seed = { method: incoming.method, headers: incoming.headers,
        ...(incoming.method === 'POST' && { body: Buffer.concat(chunks) }) };
      // Browser journeys and the separate failure fixtures represent distinct local clients.
      const client = incoming.headers['x-fixture-client'];
      const ip = client === 'direct' ? '127.0.0.2' : typeof client === 'string' && /^journey-[3-6]$/.test(client)
        ? '127.0.0.' + client.at(-1) : '127.0.0.1';
      const result = await handler(new globalThis.Request(url, seed), { ip });
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    let file = resolve(out, '.' + decodeURIComponent(url.pathname));
    if (file !== out && !file.startsWith(out + sep)) throw new Error('Invalid test path');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    res.setHeader('content-type', mime[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
let product = tag;
let fixture, lastAdmin, lastOrder, lastPayment, firstTracking;
const otherProduct = randomUUID();
const otherSku = sku + '-ALT';
let browser;
let stage = 'fixtures';
try {
  if (!full) sql("begin; insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status,stock_demo)" +
    " values ('" + product + "','" + sku + "','Módulo de prueba comercial','Fixture sintético','componentes',12500,true,'verified',0);" +
    "insert into electroshop_private.inventory(product_id,physical) values ('" + product + "',4); commit;");
  await new Promise((done, fail) => { server.once('error', fail); server.listen(4331, '127.0.0.1', done); });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  if (full) {
    stage = 'administrator verifies product and stocks real inventory';
    fixture = setupAdminFixture(sql);
    const setup = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    await setup.route('**/*', route => {
      const target = new globalThis.URL(route.request().url());
      return [site, keys.API_URL].includes(target.origin) ? route.continue() : route.abort();
    });
    await fixture.login(setup, site);
    await createVerifiedInventory(setup, sku);
    product = sql("select id from public.products where sku='" + sku + "';");
    assert.match(product, /^[a-f0-9-]{36}$/);
    const adjust = (delta) => adminRequest(setup, { product, delta, operation: randomUUID(), reason: 'Synthetic stock race' }, 'commercial-stock');
    const concurrent = await Promise.all([adjust(-3), adjust(-3)]);
    assert.deepEqual(concurrent.map(item => item.status).sort(), [200, 400]);
    assert.equal((await adjust(corrections ? 4 : 3)).status, 200);
    await setup.close();
    const denied = await globalThis.fetch(site + '/.netlify/functions/commercial-admin', { method: 'POST',
      headers: { origin: site, 'content-type': 'application/json' }, body: '{"action":"orders"}' });
    assert.equal(denied.status, 401);
  }
  const dest = resolve(repo, corrections ? 'docs/evidencia/CP-012-014-revision' : launch ? 'docs/evidencia/CP-014' : notifications ? 'docs/evidencia/CP-013' : shipping ? 'docs/evidencia/CP-012' : full ? 'docs/evidencia/CP-011' : 'docs/evidencia/CP-010');
  if (screenshots) mkdirSync(dest, { recursive: true });
  const evidence = async (page, pageName, width, theme) => {
    assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), pageName);
    await page.addScriptTag({ content: axe.source });
    const issues = await page.evaluate(async () => (await globalThis.axe.run()).violations.map((v) => v.id));
    assert.deepEqual(issues, [], pageName + ' accessibility');
    if (screenshots) await page.screenshot({ path: join(dest, [pageName, width, theme].join('-') + '.png'), fullPage: true });
  };
  for (const [width, theme] of [[360, 'light'], [360, 'dark'], [1440, 'light'], [1440, 'dark']]) {
    const carrierCheckout = shipping && width === 360 && theme === 'light';
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const customer = 'journey-' + ((width === 360 ? 3 : 5) + (theme === 'dark' ? 1 : 0));
    const blockedStorage = width === 360 && theme === 'dark';
    if (blockedStorage) await context.addInitScript((previousToken) => {
      if (globalThis.location.protocol !== 'http:') return;
      const storage = globalThis.sessionStorage;
      const returnKey = 'electroshop-payment-return';
      if (!storage.getItem('electroshop-fixture-seeded')) {
        storage.setItem(returnKey, previousToken);
        storage.setItem('electroshop-fixture-seeded', '1');
      }
      for (const method of ['getItem','setItem']) {
        const original = globalThis.Storage.prototype[method];
        globalThis.Storage.prototype[method] = function(key, ...args) {
          const blocked = key === 'electroshop-checkout' || key.startsWith('electroshop-tracking:')
            || (method === 'getItem' && key === returnKey)
            || (method === 'setItem' && key === returnKey);
          if (this === storage && blocked) throw new globalThis.DOMException('Synthetic blocked storage', 'SecurityError');
          return original.call(this, key, ...args);
        };
      }
      Object.defineProperty(globalThis.navigator, 'clipboard', { value: undefined });
    }, firstTracking.path.split('#')[1]);
    const errors = [];
    await context.addInitScript((preference) => globalThis.localStorage.setItem('electroshop-theme', preference), theme);
    await context.route('**/*', route => {
      const target = new globalThis.URL(route.request().url());
      if (target.origin === site) return route.continue({ headers: { ...route.request().headers(), 'x-fixture-client': customer } });
      if (target.origin === keys.API_URL && (target.pathname.startsWith('/rest/v1/') || (full && target.pathname.startsWith('/auth/v1/')))) return route.continue();
      errors.push('external network');
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', () => errors.push('page exception'));
    page.setDefaultTimeout(12000);
    stage = 'catalog ' + width + ' ' + theme;
    await page.goto(site + '/catalogo?q=' + sku);
    await page.getByRole('heading', { name: 'Módulo de prueba comercial' }).waitFor();
    await evidence(page, 'catalogo', width, theme);
    await page.getByRole('button', { name: 'Agregar al carrito: Módulo de prueba comercial' }).click();
    if (corrections && carrierCheckout) {
      await page.getByRole('dialog').getByRole('button', { name: 'Aumentar cantidad de Módulo de prueba comercial' }).click();
    }
    await page.getByRole('dialog').getByRole('link', { name: 'Continuar con el pedido' }).click();
    stage = 'guest checkout';
    await page.getByRole('heading', { name: 'Datos de contacto' }).waitFor();
    await page.getByLabel('Nombre completo').fill('Comprador sintético');
    await page.getByLabel('Correo electrónico').fill('buyer@example.invalid');
    if (theme === 'dark' || carrierCheckout) {
      await page.getByRole('radio', { name: carrierCheckout ? 'Paquetería' : 'Entrega manual', exact: true }).check();
      for (const [label, value] of [['Teléfono o WhatsApp', '5550001234'], ['Código postal','82000'], ['Estado','Sinaloa'],
        ['Municipio o ciudad','Mazatlán'], ['Colonia','Centro'], ['Calle','Calle de prueba'], ['Número exterior','12']]) {
        await page.getByLabel(label, { exact: true }).fill(value);
      }
      for (const [label, limit, original] of [['Calle',120,'Calle de prueba'], ['Número exterior',20,'12'],
        ['Número interior (opcional)',20,''], ['Instrucciones de entrega (opcional)',200,'']]) {
        const field = page.getByLabel(label, { exact: true });
        await field.fill('á'.repeat(limit + 1));
        assert.equal(await field.evaluate(input => input.checkValidity()), false);
        await field.fill('á'.repeat(limit));
        assert.equal(await field.evaluate(input => input.checkValidity()), true);
        await field.fill(original);
      }
    }
    await page.getByRole('button', { name: 'Cotizar pedido' }).click();
    if (carrierCheckout) await page.getByRole('radio', { name: /Paquetería simulada.*Estándar/ }).check();
    await page.getByRole('button', { name: 'Preparar pago' }).waitFor();
    if (launch) {
      await page.getByRole('checkbox', { name: 'Acepto los términos y las condiciones comerciales aplicables.' }).check();
      await page.getByRole('checkbox', { name: 'Leí el aviso de privacidad.' }).check();
      assert.equal(await page.getByRole('checkbox', { name: /Deseo recibir promociones/ }).isChecked(), false);
    }
    await evidence(page, 'checkout', width, theme);
    const beforePreference = preferenceOrders.size;
    await page.getByRole('button', { name: 'Preparar pago' }).click();
    await page.getByRole('heading', { name: 'Tu pedido está reservado' }).waitFor();
    assert.ok(page.url().includes('/checkout'));
    const savedPath = await page.getByRole('link', { name: 'Abrir enlace seguro de seguimiento' }).getAttribute('href');
    assert.ok(new RegExp('^/pedido/#[a-f0-9]{64}$').test(savedPath), 'Tracking link uses a private fragment');
    assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
    const redirectOrder = [...preferenceOrders.values()].at(-1).order;
    if (corrections && carrierCheckout) assert.equal(redirectOrder.subtotal_cents, 25000);
    firstTracking ??= { path: savedPath, reference: redirectOrder.reference };
    if (blockedStorage) {
      await page.getByRole('button', { name: 'Copiar enlace', exact: true }).click();
      assert.ok(await page.getByLabel('Enlace del pedido').inputValue() === site + savedPath, 'Clipboard fallback makes the link copyable');
    }
    await page.getByRole('button', { name: 'Ir al proveedor de pago' }).click();
    if (blockedStorage) {
      await page.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
      await page.goto(site + savedPath);
      await page.getByRole('heading', { name: 'Verificación de pago pendiente' }).waitFor();
      assert.ok(page.url().includes('#'), 'Blocked storage retains the fragment only in the browser');
      await page.reload();
    } else {
      await page.getByRole('heading', { name: 'Verificación de pago pendiente' }).waitFor();
      if (width === 1440 && theme === 'dark') {
        stage = 'two-order return selection';
        sql("begin; insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status)" +
          " values ('" + otherProduct + "','" + otherSku + "','Fixture de retorno','Sintético','componentes',12500,true,'verified');" +
          "insert into electroshop_private.inventory(product_id,physical) values ('" + otherProduct + "',1); commit;");
        const otherToken = randomBytes(32).toString('hex');
        const alternative = await requestJson('crear-pago', {
          action: 'start', token: otherToken, key: randomUUID(), total: 12500, method: 'pickup',
          name: 'Comprador sintético', email: 'buyer@example.invalid', items: [{ sku: otherSku, quantity: 1 }],
        });
        assert.equal(alternative.status, 200);
        const otherTracking = { path: '/pedido/#' + otherToken, reference: (await alternative.json()).reference };
        assert.notEqual(otherTracking.reference, redirectOrder.reference);
        await page.goto(site + savedPath);
        await page.goto(site + otherTracking.path);
        await page.getByText(otherTracking.reference, { exact: true }).waitFor();
        await page.reload();
        await page.getByText(otherTracking.reference, { exact: true }).waitFor();
        await page.goBack();
        await page.getByText(redirectOrder.reference, { exact: true }).waitFor();
        await page.goForward();
        await page.getByText(otherTracking.reference, { exact: true }).waitFor();
        await page.goto(site + '/checkout');
        await page.goto(site + '/pedido/');
        await page.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        const firstPreference = preferenceOrders.get(otherTracking.reference);
        const activePreference = preferenceOrders.get(redirectOrder.reference);
        const legacyReturn = site + '/pedido/?status=approved&external_reference=' + otherTracking.reference
          + '&preference_id=' + activePreference.id;
        await page.goto(legacyReturn);
        await page.getByText(redirectOrder.reference, { exact: true }).waitFor();
        assert.equal(await page.getByText(otherTracking.reference, { exact: true }).count(), 0);
        assert.equal(new globalThis.URL(page.url()).pathname, '/pedido/retorno/');
        await page.reload();
        for (const status of ['approved', 'pending', 'failure']) {
          await page.goto(site + '/pedido/retorno/?orden=' + redirectOrder.reference + '&status=' + status);
          await page.getByRole('heading', { name: 'Verificación de pago pendiente' }).waitFor();
          await page.getByText(redirectOrder.reference, { exact: true }).waitFor();
        }
        await page.goto(site + '/pedido/retorno/?orden=' + redirectOrder.reference + '&preference_id=' + firstPreference.id);
        await page.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        await page.goto(site + otherTracking.path);
        await page.getByRole('button', { name: 'Volver al pago' }).click();
        await page.waitForURL('**/pedido/retorno/');
        await page.getByText(otherTracking.reference, { exact: true }).waitFor();
        await page.goto(activePreference.url);
        await page.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        assert.equal(await page.getByText(otherTracking.reference, { exact: true }).count(), 0);
        await page.reload();
        await page.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        await page.goto(site + savedPath);
        await page.getByRole('button', { name: 'Volver al pago' }).click();
        await page.waitForURL('**/pedido/retorno/');
        await page.getByText(redirectOrder.reference, { exact: true }).waitFor();
        const separate = await context.newPage();
        await separate.goto(site + otherTracking.path);
        await separate.getByText(otherTracking.reference, { exact: true }).waitFor();
        await separate.goto(legacyReturn);
        await separate.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        await separate.goto(site + '/checkout');
        await separate.goto(site + '/pedido/');
        await separate.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        await separate.goto(site + otherTracking.path);
        await separate.getByText(otherTracking.reference, { exact: true }).waitFor();
        await separate.getByRole('button', { name: 'Volver al pago' }).click();
        await separate.waitForURL('**/pedido/retorno/');
        await separate.getByText(otherTracking.reference, { exact: true }).waitFor();
        await separate.evaluate(() => globalThis.sessionStorage.clear());
        await separate.reload();
        await separate.getByRole('heading', { name: 'Pedido no disponible' }).waitFor();
        await separate.close();
      }
      await page.reload();
      await page.getByText(redirectOrder.reference, { exact: true }).waitFor();
      await Promise.all([
        page.waitForEvent('framenavigated', frame => frame === page.mainFrame()),
        page.getByRole('button', { name: 'Volver al pago' }).click(),
      ]);
    }
    assert.equal(preferenceOrders.size, beforePreference + (width === 1440 && theme === 'dark' ? 2 : 1));
    stage = 'verification pending';
    await page.getByRole('heading', { name: 'Verificación de pago pendiente' }).waitFor();
    assert.ok(!page.url().includes('approved'));
    assert.ok(await page.evaluate(() => globalThis.localStorage.getItem('electroshop-cart') !== null));
    assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
    await evidence(page, 'verificacion', width, theme);
    const last = redirectOrder;
    const id = String(10000000000 + Number.parseInt(tag.slice(0, 8), 16) + observations.size);
    observations.set(id, { id, reference: last.reference, cents: last.total_cents, refund: 0, state: 'approved', observed: new Date().toISOString() });
    stage = 'verified webhook';
    const correct = observations.get(id);
    if (full) {
      observations.set(id, { ...correct, cents: correct.cents + 1 });
      const invalid = paymentNotification(id);
      assert.equal((await invalid()).status, 200);
      assert.equal((await invalid()).status, 200);
      assert.equal(sql("select count(*) from electroshop_private.payment_exceptions where provider_id='" + id + "' and resolved_at is null;"), '1');
      await page.getByRole('button', { name: 'Actualizar estado' }).click();
      await page.getByRole('heading', { name: 'Verificación de pago pendiente' }).waitFor();
      observations.set(id, { ...correct, observed: new Date().toISOString() });
    }
    if (full && width === 360 && theme === 'light') {
      const reviewer = await context.newPage();
      await fixture.login(reviewer, site);
      await reviewer.getByRole('navigation', { name: 'Navegación administrativa' }).getByRole('button', { name: 'Pagos' }).click();
      await reviewer.getByRole('table', { name: 'Incidencias de pago' }).getByText('Importe distinto al total del pedido').waitFor();
      await reviewer.getByRole('table', { name: 'Incidencias de pago' }).getByRole('button', { name: last.reference }).click();
      await reviewer.getByLabel('ID de pago de proveedor').fill(id);
      await reviewer.getByRole('button', { name: 'Consultar y conciliar' }).click();
      await reviewer.getByRole('table', { name: 'Incidencias de pago' }).getByText('Conciliada', { exact: true }).waitFor();
      await reviewer.close();
    } else {
      const notify = paymentNotification(id);
      assert.equal((await notify()).status, 200);
      assert.equal((await notify()).status, 200);
    }
    await page.getByRole('button', { name: 'Actualizar estado' }).click();
    await page.getByRole('heading', { name: 'Pago confirmado' }).waitFor();
    if (!blockedStorage) await page.waitForFunction(() => globalThis.localStorage.getItem('electroshop-cart') === null);
    await evidence(page, 'seguimiento', width, theme);
    const tracking = await page.getByRole('link', { name: 'Abrir enlace seguro de seguimiento' }).getAttribute('href');
    const guest = await context.newPage();
    await guest.goto(site + tracking);
    await guest.getByRole('heading', { name: 'Pago confirmado' }).waitFor();
    assert.equal(guest.url().includes('#'), blockedStorage);
    assert.equal(await guest.getByText('buyer@example.invalid').count(), 0);
    if (full) {
      stage = 'admin reviews the order and prepares dispatch ' + width + ' ' + theme;
      const admin = await context.newPage();
      admin.setDefaultTimeout(15000);
      admin.on('pageerror', () => errors.push('admin page exception'));
      await fixture.login(admin, site);
      await verifyAdminFlow(admin, last.reference, sku, (tab, name) => evidence(tab, name, width, theme));
      const [updatedTracking] = await Promise.all([guest.waitForResponse(response => response.url().endsWith('/commercial-checkout')
        && response.request().postDataJSON()?.action === 'get'), guest.getByRole('button', { name: 'Actualizar estado' }).click()]);
      assert.equal(updatedTracking.status(), 200, 'Tracking after preparation: ' + (await updatedTracking.json()).error);
      await guest.getByText(theme === 'light' && !carrierCheckout ? 'Listo para recoger' : 'Listo para despacho', { exact: true }).waitFor();
      if (shipping && !(width === 1440 && theme === 'dark')) {
        stage = 'shipping and pickup ' + width + ' ' + theme;
        await admin.getByRole('navigation', { name: 'Navegación administrativa' }).getByRole('button', { name: 'Envíos', exact: true }).click();
        await admin.getByLabel('Referencia o número de guía').fill(last.reference);
        await admin.getByRole('button', { name: 'Aplicar filtros' }).click();
        await admin.getByRole('button', { name: last.reference, exact: true }).click();
        const delivery = admin.getByRole('region', { name: 'Envío y recolección', exact: true });
        const register = delivery.getByRole('button', { name: 'Registrar entrega' });
        if (carrierCheckout) {
          await delivery.getByRole('button', { name: 'Crear envío de paquetería' }).click();
          if (corrections) {
            stage = 'archive and retry a verified rejected shipment';
            await delivery.getByRole('button', { name: 'Archivar intento rechazado' }).click();
            await delivery.getByText('Intento archivado. Cotiza de nuevo para preparar otro envío.').waitFor();
            await delivery.getByText('Cotizar paquetería con el paquete verificado').click();
            for (const [label, value] of [['Peso (g)', '2000'], ['Largo (cm)', '22'], ['Ancho (cm)', '16'], ['Alto (cm)', '22'],
              ['Clave de Carta Porte', '11111111'], ['Clave de empaque', '4G']]) {
              await delivery.getByLabel(label, { exact: true }).fill(value);
            }
            await delivery.getByRole('button', { name: 'Consultar servicios' }).click();
            const service = delivery.getByLabel('Servicio y costo operativo');
            await service.selectOption({ index: 1 });
            await delivery.getByRole('button', { name: 'Confirmar servicio' }).click();
            const retry = () => adminRequest(admin, { action: 'carrier_create', reference: last.reference, operation: randomUUID() });
            await delivery.getByText('Servicio seleccionado. El total del pedido se conserva.').waitFor();
            const attempts = await Promise.all([retry(), retry()]);
            assert.deepEqual(attempts.map(attempt => attempt.status).sort(), [200,409]);
            assert.equal(createCalls, 2);
            await admin.getByRole('button', { name: 'Volver al listado' }).click();
            await admin.getByRole('button', { name: last.reference, exact: true }).click();
            globalThis.console.log('PASS: Admin archived a confirmed rejection and two concurrent retries resulted in one new mock shipment.');
          }
          const label = delivery.getByRole('button', { name: 'Descargar guía PDF' });
          await label.waitFor();
          const repeated = await adminRequest(admin, { action: 'carrier_create', reference: last.reference, operation: randomUUID() });
          assert.equal(repeated.status, 409);
          const [pdf] = await Promise.all([admin.waitForEvent('download'), label.click()]);
          assert.match(pdf.suggestedFilename(), /^ES-[A-F0-9]{16}\.pdf$/);
          await register.click();
          await delivery.getByText('Enviado', { exact: true }).waitFor();
          if (corrections) {
            stage = 'protected active shipment tracking worker';
            const poll = (secret) => requestJson('shipping-tracking-worker', {}, 'Bearer ' + secret);
            assert.equal((await poll('invalid')).status, 401);
            if (trackingRace) {
              stage = 'worker and administrator tracking race';
              const ref = last.reference;
              const due = () => sql("update electroshop_private.shipping_tracking_gate set operation=null,available_at=clock_timestamp()-interval '1 second' where environment='local';" +
                "update electroshop_private.shipments set tracking_next_at=clock_timestamp()-interval '1 second',tracking_lease=null,tracking_lease_until=null " +
                "where order_id=(select id from electroshop_private.orders where reference='" + ref + "');");
              const state = () => sql("select o.payment_state||':'||s.status||':'||(select count(*) from electroshop_private.commercial_audit a " +
                "where a.order_id=o.id and a.action='shipping_tracking_refresh') from electroshop_private.orders o " +
                "join electroshop_private.shipments s on s.order_id=o.id where o.reference='" + ref + "';");
              const refresh = () => adminRequest(admin, { action: 'carrier_refresh', reference: ref, operation: randomUUID() });
              const worker = async () => { const response = await poll(trackingSecret); return { status: response.status, body: await response.json() }; };
              for (const winner of ['worker', 'admin']) {
                due();
                let start;
                const started = new Promise(resolve => { start = resolve; });
                let unblock;
                const wait = new Promise(resolve => { unblock = resolve; });
                let calls = 0;
                lookupControl = async id => {
                  calls++;
                  start();
                  await wait;
                  return { id, tracking: 'QA-' + id.slice(0, 8).toUpperCase(), label: 'mock', status: 'in_transit', observed: new Date().toISOString() };
                };
                const first = winner === 'worker' ? worker() : refresh();
                await Promise.race([started, new Promise((_, reject) => globalThis.setTimeout(() => reject(new Error('Provider lookup was not entered')), 10000))]);
                const second = await (winner === 'worker' ? refresh() : worker());
                assert.equal(second.status, winner === 'worker' ? 429 : 200);
                if (winner === 'admin') assert.equal(second.body.processed, 0);
                assert.equal(calls, 1);
                unblock();
                const completed = await first;
                assert.equal(completed.status, 200);
                if (winner === 'worker') assert.equal(completed.body.processed, 1);
                assert.equal(calls, 1);
                assert.equal(state(), 'approved:in_transit:1');
              }
              for (const winner of ['worker', 'admin']) {
                due();
                let calls = 0;
                lookupControl = async () => { calls++; throw new ShippingRateLimited(480); };
                const limited = await (winner === 'worker' ? worker() : refresh());
                assert.equal(limited.status, winner === 'worker' ? 200 : 429);
                if (winner === 'worker') assert.equal(limited.body.deferred, 1);
                const other = await (winner === 'worker' ? refresh() : worker());
                assert.equal(other.status, winner === 'worker' ? 429 : 200);
                if (winner === 'admin') assert.equal(other.body.processed, 0);
                assert.equal(calls, 1);
                assert.equal(sql("select available_at>clock_timestamp()+interval '470 seconds' from electroshop_private.shipping_tracking_gate where environment='local';"), 't');
                assert.equal(state(), 'approved:in_transit:1');
              }
              lookupControl = undefined;
              due();
              globalThis.console.log('PASS: Worker and administrator compete for a single lookup in both acquisition orders; both 429 paths share Retry-After and preserve payment and event deduplication.');
            }
            const results = await Promise.all([poll(trackingSecret), poll(trackingSecret)].map(async pending => {
              const response = await pending;
              assert.equal(response.status, 200);
              return (await response.json()).processed;
            }));
            assert.deepEqual(results.sort(), [0, 1]);
            await new Promise(done => globalThis.setTimeout(done, 2100));
            const refresh = () => adminRequest(admin, { action: 'carrier_refresh', reference: last.reference, operation: randomUUID() });
            const concurrentRefresh = await Promise.all([refresh(), refresh()]);
            assert.deepEqual(concurrentRefresh.map(result => result.status).sort(), [200, 429]);
            await new Promise(done => globalThis.setTimeout(done, 2100));
            globalThis.console.log('PASS: Concurrent administrative tracking refreshes share the provider lease.');
            globalThis.console.log('PASS: Multi-unit checkout and concurrent tracking workers processed exactly one synthetic shipment.');
          }
          await delivery.getByRole('button', { name: 'Actualizar seguimiento' }).click();
          await delivery.getByText('Entregado', { exact: true }).waitFor();
        } else if (theme === 'dark') {
          await delivery.getByLabel('Paquetería (opcional)').fill('Transportista de prueba');
          await delivery.getByLabel('Número de guía (opcional)').fill('QA-MANUAL-001');
          await register.click();
          await delivery.getByRole('combobox', { name: 'Acción de entrega' }).selectOption('dispatch');
          await register.click();
          await delivery.getByRole('combobox', { name: 'Acción de entrega' }).selectOption('deliver');
          const [delivered] = await Promise.all([admin.waitForResponse(response => response.url().endsWith('/commercial-admin')
            && response.request().postDataJSON()?.action === 'shipping_deliver'), register.click()]);
          assert.equal(delivered.status(), 200, 'Manual delivery RPC: ' + (await delivered.json()).error);
          await delivery.getByText('Entregado', { exact: true }).waitFor();
        } else {
          await register.click();
          await delivery.getByText('Recogido', { exact: true }).waitFor();
        }
        await evidence(admin, 'envio-admin', width, theme);
        await guest.getByRole('button', { name: 'Actualizar estado' }).click();
        await guest.getByText(theme === 'light' && !carrierCheckout ? 'Recogido' : 'Entregado', { exact: true }).first().waitFor();
        await evidence(guest, 'envio-seguimiento', width, theme);
        if (corrections && carrierCheckout) {
          stage = 'private email recovery';
          const recoveryPage = await context.newPage();
          await recoveryPage.goto(site + '/pedido/recuperar/');
          assert.match(await recoveryPage.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
          assert.equal(await recoveryPage.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
          await recoveryPage.getByLabel('Referencia del pedido').fill(last.reference);
          await recoveryPage.getByLabel('Correo del pedido').fill('buyer@example.invalid');
          await evidence(recoveryPage, 'recuperar-seguimiento', width, theme);
          await recoveryPage.getByRole('button', { name: 'Solicitar enlace' }).click();
          await recoveryPage.getByText('Si los datos corresponden a un pedido, recibirás un enlace para recuperar el seguimiento.').waitFor();
          assert.equal((await requestJson('tracking-recovery-worker', {}, 'Bearer invalid')).status, 401);
          assert.deepEqual(await (await requestJson('tracking-recovery-worker', {}, 'Bearer ' + mailSecret)).json(), { processed: 1 });
          try {
            stage = 'private email recovery preview GET';
            const preview = await globalThis.fetch(recoveryLink);
            assert.equal(preview.status, 200);
            stage = 'private email recovery confirmation screen';
            await recoveryPage.goto(recoveryLink);
            const confirmation = recoveryPage.getByRole('button', { name: 'Confirmar recuperación' });
            await confirmation.waitFor();
            const duplicate = await context.newPage();
            await duplicate.goto(recoveryLink);
            await duplicate.getByRole('button', { name: 'Confirmar recuperación' }).waitFor();
            const redeemResponse = (page) => page.waitForResponse(response => response.url().endsWith('/tracking-recovery'));
            const done = Promise.all([redeemResponse(recoveryPage), redeemResponse(duplicate)]);
            stage = 'private email recovery concurrent POST';
            await Promise.all([confirmation.click(), duplicate.getByRole('button', { name: 'Confirmar recuperación' }).click()]);
            const results = await done;
            stage = 'private email recovery POST status ' + results.map(response => response.status()).join('/');
            assert.deepEqual(results.map(response => response.status()).sort(), [200,404]);
            stage = 'private email recovery tracking view';
            await (results[0].ok() ? recoveryPage : duplicate).getByRole('heading', { name: 'Pago confirmado' }).waitFor();
            await guest.getByText('Entregado', { exact: true }).first().waitFor();
            await duplicate.close();
          } catch { throw new Error('Mock recovery did not preserve the preview, single redemption and tracking contract.'); }
          await recoveryPage.close();
          globalThis.console.log('PASS: Browser recovery request, private page metadata, mocked email preview, concurrent redemption, and legacy tracking passed.');
        }
        if (notifications && carrierCheckout) {
          stage = 'transactional notification worker and admin history';
          const processNotification = () => requestJson('notification-worker', {}, 'Bearer ' + workerToken);
          assert.equal((await requestJson('notification-worker', {}, 'Bearer invalid')).status, 401);
          const parallel = await Promise.all(Array.from({ length: 8 }, processNotification));
          assert.ok(parallel.every(response => response.ok));
          const processed = await Promise.all(parallel.map(response => response.json()));
          assert.equal(processed.reduce((sum, result) => sum + result.processed, 0), 6);
          await admin.getByRole('navigation', { name: 'Navegación administrativa' }).getByRole('button', { name: 'Notificaciones', exact: true }).click();
          await admin.getByLabel('Referencia del pedido').fill(last.reference);
          await admin.getByRole('button', { name: 'Aplicar filtros' }).click();
          const history = admin.getByRole('table', { name: 'Historial de notificaciones' });
          await history.getByRole('button', { name: /Ver Entrega registrada/ }).click();
          await admin.getByRole('table', { name: 'Intentos de notificación' }).getByText('Procesamiento iniciado').waitFor();
          assert.equal(await history.getByText('Aceptada por el proveedor').count(), 6);
          assert.equal(await admin.getByText('buyer@example.invalid', { exact: true }).count(), 0);
          await evidence(admin, 'notificaciones-admin', width, theme);
          globalThis.console.log('PASS: Concurrent notification workers delivered each synthetic order event once to the mock and the admin read redacted history.');
          if (launch) {
            stage = 'launch readiness and privacy';
            await admin.getByRole('navigation', { name: 'Navegación administrativa' }).getByRole('button', { name: 'Lanzamiento', exact: true }).click();
            const checks = admin.getByRole('table', { name: 'Estado de preparación' });
            await checks.getByText('Aviso de privacidad', { exact: true }).waitFor();
            assert.equal(await checks.getByText('Verificada', { exact: true }).count(), 0);
            await admin.getByLabel('Pedido de la solicitud').fill(last.reference);
            await admin.getByRole('button', { name: 'Registrar solicitud' }).click();
            await admin.getByRole('table', { name: 'Solicitudes de privacidad' }).getByRole('button', { name: last.reference }).click();
            await admin.getByRole('button', { name: 'Confirmar identidad verificada' }).click();
            await admin.getByRole('button', { name: 'Registrar respuesta al titular' }).click();
            await admin.getByRole('table', { name: 'Solicitudes de privacidad' }).getByText('Atendida').waitFor();
            await evidence(admin, 'lanzamiento-admin', width, theme);
            const policyPage = await context.newPage();
            await policyPage.goto(site + '/privacidad/');
            await policyPage.getByRole('heading', { name: 'Aviso de privacidad', exact: true }).waitFor();
            assert.match(await policyPage.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
            await evidence(policyPage, 'aviso-privacidad', width, theme);
            await policyPage.close();
          }
        }
      }
      lastAdmin = admin;
      lastOrder = last;
      lastPayment = id;
    }
    assert.deepEqual(errors, []);
    if (!full || width !== 1440 || theme !== 'dark') await context.close();
  }
  stage = 'allocation';
  assert.equal(sql("select physical||':'||reserved from electroshop_private.inventory where product_id='" + product + "';"), '0:0');
  if (full) {
    stage = 'audited refund reconciliation and membership revocation';
    const order = lastOrder.reference;
    const request = { action: 'refund_request', reference: order, operation: randomUUID(), note: 'Synthetic refund review' };
    assert.equal((await adminRequest(lastAdmin, request)).body.result.payment, 'approved');
    const invalid = { action: 'reconcile', reference: order, paymentId: '99999999999', operation: randomUUID() };
    assert.equal((await adminRequest(lastAdmin, invalid)).status, 503);
    const payment = observations.get(lastPayment);
    observations.set(lastPayment, { ...payment, state: 'refunded', refund: payment.cents, observed: new Date().toISOString() });
    const recover = { ...invalid, paymentId: lastPayment, operation: randomUUID() };
    assert.equal((await adminRequest(lastAdmin, recover)).body.result, 'recorded');
    assert.equal((await adminRequest(lastAdmin, recover)).body.result, 'duplicate');
    assert.equal(sql("select physical from electroshop_private.inventory where product_id='" + product + "';"), '0');
    stage = 'failure and reservation recovery with local Functions';
    const draft = () => ({
      action: 'start', items: [{ sku, quantity: 1 }], method: 'pickup', name: 'Fixture',
      email: 'buyer@example.invalid', token: randomBytes(32).toString('hex'), key: randomUUID(), total: 12500,
    });
    assert.equal((await requestJson('crear-pago', draft())).status, 409);
    assert.equal((await requestJson('crear-pago', { ...draft(), email: 'invalid' })).status, 400);
    if (launch) assert.equal((await requestJson('crear-pago', { ...draft(), policy: null })).status, 409);
    assert.equal((await adminRequest(lastAdmin, { product, delta: 3, operation: randomUUID(), reason: 'Synthetic failure fixtures' }, 'commercial-stock')).status, 200);
    const declined = draft();
    const declinedLink = await requestJson('crear-pago', declined);
    assert.equal(declinedLink.status, 200);
    const declinedOrder = await declinedLink.json();
    const declineId = String(Number(lastPayment) + 100);
    observations.set(declineId, { id: declineId, reference: declinedOrder.reference, cents: 12500, refund: 0, state: 'rejected', observed: new Date().toISOString() });
    assert.equal((await paymentNotification(declineId)()).status, 200);
    const guestState = async (token) => {
      const result = await requestJson('commercial-checkout', { action: 'get', token });
      assert.equal(result.status, 200, 'Local failure fixture status lookup succeeds');
      return result.json();
    };
    assert.equal((await guestState(declined.token)).payment, 'rejected');
    assert.equal((await guestState(declined.token)).fulfillment, 'cancelled');
    const abandoned = draft();
    assert.equal((await requestJson('crear-pago', abandoned)).status, 200);
    const abandonedOrder = await guestState(abandoned.token);
    sql("update electroshop_private.orders set expires_at=clock_timestamp()-interval '1 second' where reference='" + abandonedOrder.reference + "';");
    assert.equal(sql("select count(*) from electroshop_private.orders where reference<>'" + abandonedOrder.reference +
      "' and fulfillment_state='awaiting_payment' and expires_at<=clock_timestamp();"), '0');
    const expiry = await requestJson('commercial-expire', {}, 'Bearer ' + cfg.expireSecret);
    assert.equal(expiry.status, 200);
    assert.equal((await expiry.json()).released, 1);
    assert.equal((await guestState(abandoned.token)).fulfillment, 'cancelled');
    for (const offset of [101, 102]) {
      const id = String(Number(lastPayment) + offset);
      observations.set(id, { id, reference: abandonedOrder.reference, cents: 12500, refund: 0, state: 'approved', observed: new Date().toISOString() });
      assert.equal((await paymentNotification(id)()).status, 200);
      assert.equal((await guestState(abandoned.token)).fulfillment, 'manual_review');
    }
    const cancellable = draft();
    const cancelRef = sql("select public.commercial_guest('create','" + cancellable.token + "','" + cancellable.key +
      "',jsonb_build_object('method','pickup','name','Fixture','email','buyer@example.invalid','items'," +
      "jsonb_build_array(jsonb_build_object('sku','" + sku + "','quantity',1))),'{\"pickup\":true,\"reservation_minutes\":20}')->>'reference';");
    const cancelled = await adminRequest(lastAdmin, { action: 'cancel', reference: cancelRef, operation: randomUUID(), note: 'Synthetic cancellation' });
    assert.equal(cancelled.body.result.fulfillment, 'cancelled');
    assert.equal(sql("select physical||':'||reserved from electroshop_private.inventory where product_id='" + product + "';"), '3:0');
    fixture.revoke();
    assert.equal((await adminRequest(lastAdmin, { action: 'detail', reference: order })).status, 403);
    await lastAdmin.getByRole('navigation', { name: 'Navegación administrativa' }).getByRole('button', { name: 'Resumen' }).click();
    await lastAdmin.getByRole('heading', { name: 'Acceso no autorizado' }).waitFor();
    globalThis.console.log('PASS: Local failure flows covered invalid checkout, insufficient stock, rejection, expiry, late and conflicting approvals, cancellation and revocation.');
    globalThis.console.log('PASS: Authorized admin created the verified product and stock, reviewed four orders and advanced them to ready for dispatch. Concurrent stock edits, private reads, role revocation, failed reconciliation and synthetic refund passed. Tracking recovery, exception reconciliation and axe passed.');
  }
  globalThis.console.log('PASS: Four local browser flows across desktop/mobile and light/dark. Verified synthetic webhooks, stock allocations, cart timing, guest privacy and axe. Two-order history, legacy and dedicated payment returns, independent tabs and repeated payment resume verified.');
} catch (error) {
  globalThis.console.error('Commercial smoke failed at ' + stage + '.');
  throw error;
} finally {
  await browser?.close();
  if (server.listening) await new Promise((done) => server.close(done));
  product = sql("select id from public.products where sku='" + sku + "';") || product;
  const orderKeys = "select order_id as id from electroshop_private.order_items where product_id in ('" + product + "','" + otherProduct + "')";
  const orderIds = sql('select id from (' + orderKeys + ') matched;').split(/\r?\n/).filter(Boolean);
  sql('begin; delete from electroshop_private.payment_events where provider=\'mock\' and provider_id in (select provider_id from electroshop_private.payments where order_id in (' + orderKeys + ') union select provider_id from electroshop_private.payment_exceptions where order_id in (' + orderKeys + '));' +
    (notifications ? 'delete from electroshop_private.notification_attempts where notification_id in (select id from electroshop_private.notification_outbox where order_id in (' + orderKeys + '));' +
      'delete from electroshop_private.notification_projection_retry where audit_id in (select id from electroshop_private.commercial_audit where order_id in (' + orderKeys + '));' : '') +
    [...(notifications ? ['notification_consent','notification_outbox','notification_payment_state'] : []),
      ...(launch ? ['order_policy_acceptance','privacy_requests'] : []),
      ...(corrections ? ['tracking_recovery','shipping_attempt_archive'] : []),
      ...(shipping ? ['shipping_attempts','shipments','shipping_orders'] : []),'payment_exceptions','payments','payment_attempts','order_addresses','order_contacts','reservations','inventory_movements','commercial_audit','order_items']
      .map((table) => 'delete from electroshop_private.' + table + ' where order_id in (' + orderKeys + ');').join('') +
    'delete from electroshop_private.orders where id::text in (' +
    orderIds.map((id) => "'" + id + "'").concat("''").join(',') + "); delete from electroshop_private.inventory_movements where product_id='" +
    product + "'; delete from electroshop_private.commercial_audit where product_id='" + product +
    "'; delete from electroshop_private.inventory where product_id='" + product +
    "'; delete from electroshop_private.inventory where product_id='" + otherProduct +
    "'; delete from public.products where id in ('" + product + "','" + otherProduct + "'); commit;");
  const buckets = [1,2,3,4,5,6].map(part => '127.0.0.' + part).flatMap(ip => ['checkout','shipping-quotes','new-payment','availability','commercial-admin','shipping-admin','stock'].map(scope =>
    createHmac('sha256', cfg.rateSecret).update(scope + ':' + ip).digest('hex')));
  sql('delete from electroshop_private.commercial_rate where bucket in (' +
    buckets.map(bucket => "decode('" + bucket + "','hex')").join(',') + ');');
  fixture?.cleanup();
}
