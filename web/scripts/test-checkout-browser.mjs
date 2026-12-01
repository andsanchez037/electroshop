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
import { configFrom, createCheckoutHandler } from '../netlify/lib/commerce.ts';
import { createPaymentHandler, createWebhookHandler } from '../netlify/lib/checkout-pro.ts';

const root = fileURLToPath(new globalThis.URL('../', import.meta.url));
const repo = resolve(root, '..');
const run = (name, args, input) => spawnSync(name, args, {
  cwd: root, input, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024,
});
const sql = (statement) => {
  const result = run('docker', ['exec', '-i', 'supabase_db_electroshop-local', 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], statement);
  if (result.status !== 0) throw new Error('Synthetic SQL failed; output withheld.');
  return result.stdout.trim();
};
assert.equal(process.argv.length, 2, 'This test takes no arguments or remote destinations');
const docker = run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
assert.ok(isLocalDocker(process.env.DOCKER_HOST || docker.stdout?.trim() || ''));
assert.equal(run('docker', ['inspect', '--format', '{{ index .Config.Labels "com.supabase.cli.project" }}', 'supabase_db_electroshop-local']).stdout.trim(), 'electroshop-local');
const local = run('supabase', ['status', '--workdir', repo, '-o', 'json']);
assert.equal(local.status, 0, 'Start the local Supabase stack.');
const keys = JSON.parse(local.stdout);
assert.equal(keys.API_URL, 'http://127.0.0.1:54321');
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
const cfg = configFrom({
  COMMERCIAL_CHECKOUT_MODE: 'local', COMMERCIAL_CHECKOUT_ENABLED: 'true', APP_BASE_URL: site,
  COMMERCE_SUPABASE_URL: keys.API_URL, COMMERCE_SUPABASE_PUBLISHABLE_KEY: keys.PUBLISHABLE_KEY,
  COMMERCE_SUPABASE_SERVER_KEY: keys.SECRET_KEY || keys.SERVICE_ROLE_KEY, COMMERCE_RATE_SECRET: randomBytes(32).toString('hex'),
  COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true', COMMERCE_MANUAL_DELIVERY_CENTS: '7500',
});
assert.ok(cfg);
const preferenceOrders = new Map();
const observations = new Map();
const checkoutRuntime = {
  config: cfg, enabled: true, webhookSecret: randomBytes(32).toString('hex'),
  provider: {
    name: 'mock',
    async create(order) {
      assert.ok(!preferenceOrders.has(order.reference), 'Duplicate preference creation');
      const record = { id: randomUUID(), url: site + '/pedido/?status=approved' };
      preferenceOrders.set(order.reference, { ...record, order });
      return record;
    },
    async recover(order) { return preferenceOrders.get(order.reference); },
    async payment(id) {
      const payment = observations.get(id);
      if (!payment) throw new Error('Unknown mock payment');
      return payment;
    },
    redirect(url) { assert.equal(url, site + '/pedido/?status=approved'); return url; },
  },
};
const checkout = createCheckoutHandler(cfg);
const pay = createPaymentHandler(checkoutRuntime);
const webhook = createWebhookHandler(checkoutRuntime);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer(async (incoming, res) => {
  try {
    const url = new globalThis.URL(incoming.url, site);
    const handler = url.pathname === '/commerce-settings.json' || url.pathname.endsWith('/commercial-checkout') ? checkout
      : url.pathname.endsWith('/crear-pago') ? pay : url.pathname.endsWith('/webhook-mp') ? webhook : undefined;
    if (handler) {
      const chunks = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const seed = { method: incoming.method, headers: incoming.headers,
        ...(incoming.method === 'POST' && { body: Buffer.concat(chunks) }) };
      const result = await handler(new globalThis.Request(url, seed), { ip: '127.0.0.1' });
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
const product = randomUUID();
const sku = 'QA-COMMERCE-' + product.slice(0, 8).toUpperCase();
let browser;
let stage = 'fixtures';
const ids = 'select order_id from electroshop_private.order_items where product_id=' + "'" + product + "'";
try {
  sql("begin; insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status,stock_demo)" +
    " values ('" + product + "','" + sku + "','Módulo de prueba comercial','Fixture sintético','componentes',12500,true,'verified',0);" +
    "insert into electroshop_private.inventory(product_id,physical) values ('" + product + "',4); commit;");
  await new Promise((done, fail) => { server.once('error', fail); server.listen(4331, '127.0.0.1', done); });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const dest = resolve(repo, 'docs/evidencia/CP-010');
  mkdirSync(dest, { recursive: true });
  const evidence = async (page, pageName, width, theme) => {
    assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), pageName);
    await page.addScriptTag({ content: axe.source });
    const issues = await page.evaluate(async () => (await globalThis.axe.run()).violations.map((v) => v.id));
    assert.deepEqual(issues, [], pageName + ' accessibility');
    await page.screenshot({ path: join(dest, [pageName, width, theme].join('-') + '.png'), fullPage: true });
  };
  for (const [width, theme] of [[360, 'light'], [360, 'dark'], [1440, 'light'], [1440, 'dark']]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const errors = [];
    await context.addInitScript((preference) => globalThis.localStorage.setItem('electroshop-theme', preference), theme);
    await context.route('**/*', route => {
      const target = new globalThis.URL(route.request().url());
      if (target.origin === site || (target.origin === keys.API_URL && target.pathname.startsWith('/rest/v1/'))) return route.continue();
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
    await page.getByRole('dialog').getByRole('link', { name: 'Continuar con el pedido' }).click();
    stage = 'guest checkout';
    await page.getByRole('heading', { name: 'Datos de contacto' }).waitFor();
    await page.getByLabel('Nombre completo').fill('Comprador sintético');
    await page.getByLabel('Correo electrónico').fill('buyer@example.invalid');
    if (theme === 'dark') {
      await page.getByRole('radio', { name: 'Entrega manual' }).check();
      for (const [label, value] of [['Teléfono o WhatsApp', '5550001234'], ['Código postal','01000'], ['Estado','Ejemplo'],
        ['Municipio o ciudad','Municipio'], ['Colonia','Colonia'], ['Calle','Calle de prueba'], ['Número exterior','12']]) {
        await page.getByLabel(label, { exact: true }).fill(value);
      }
    }
    await page.getByRole('button', { name: 'Cotizar pedido' }).click();
    await page.getByRole('button', { name: 'Continuar al pago' }).waitFor();
    await evidence(page, 'checkout', width, theme);
    await page.getByRole('button', { name: 'Continuar al pago' }).click();
    stage = 'verification pending';
    await page.getByRole('heading', { name: 'Verificación de pago pendiente' }).waitFor();
    assert.ok(!page.url().includes('approved'));
    assert.ok(await page.evaluate(() => globalThis.localStorage.getItem('electroshop-cart') !== null));
    assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
    await evidence(page, 'verificacion', width, theme);
    const last = [...preferenceOrders.values()].at(-1).order;
    const id = String(10000000000 + Number.parseInt(product.slice(0, 8), 16) + observations.size);
    observations.set(id, { id, reference: last.reference, cents: last.total_cents, refund: 0, state: 'approved', observed: new Date().toISOString() });
    const stamp = String(Date.now());
    const requestId = 'synthetic-' + randomUUID();
    const manifest = 'id:' + id + ';request-id:' + requestId + ';ts:' + stamp + ';';
    const signature = createHmac('sha256', checkoutRuntime.webhookSecret).update(manifest).digest('hex');
    const notify = () => globalThis.fetch(site + '/.netlify/functions/webhook-mp?data.id=' + id + '&type=payment', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-request-id': requestId, 'x-signature': 'ts=' + stamp + ',v1=' + signature },
      body: JSON.stringify({ type: 'payment', data: { id } }),
    });
    stage = 'verified webhook';
    assert.equal((await notify()).status, 200);
    assert.equal((await notify()).status, 200);
    await page.getByRole('button', { name: 'Actualizar estado' }).click();
    await page.getByRole('heading', { name: 'Pago confirmado' }).waitFor();
    await page.waitForFunction(() => globalThis.localStorage.getItem('electroshop-cart') === null);
    await evidence(page, 'seguimiento', width, theme);
    const tracking = await page.getByRole('link', { name: 'Enlace seguro de seguimiento' }).getAttribute('href');
    const guest = await context.newPage();
    await guest.goto(site + tracking);
    await guest.getByRole('heading', { name: 'Pago confirmado' }).waitFor();
    assert.ok(!guest.url().includes('#'));
    assert.equal(await guest.getByText('buyer@example.invalid').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }
  stage = 'allocation';
  assert.equal(sql("select physical||':'||reserved from electroshop_private.inventory where product_id='" + product + "';"), '0:0');
  globalThis.console.log('PASS: Four local browser flows across desktop/mobile and light/dark. Verified synthetic webhooks, stock allocations, cart timing, guest privacy and axe. 16 screenshots.');
} catch (error) {
  globalThis.console.error('Commercial smoke failed at ' + stage + '.');
  throw error;
} finally {
  await browser?.close();
  if (server.listening) await new Promise((done) => server.close(done));
  const orderKeys = 'select id from electroshop_private.orders where id in (' + ids + ')';
  const orderIds = sql('select id from (' + orderKeys + ') matched;').split(/\r?\n/).filter(Boolean);
  sql('begin; delete from electroshop_private.payment_events where provider_id in (select provider_id from electroshop_private.payments where order_id in (' + orderKeys + '));' +
    ['payments','payment_attempts','order_addresses','order_contacts','reservations','inventory_movements','commercial_audit','order_items']
      .map((table) => 'delete from electroshop_private.' + table + ' where order_id in (' + orderKeys + ');').join('') +
    'delete from electroshop_private.orders where id::text in (' +
    orderIds.map((id) => "'" + id + "'").concat("''").join(',') + "); delete from electroshop_private.inventory where product_id='" +
    product + "'; delete from public.products where id='" + product + "'; commit;");
}
