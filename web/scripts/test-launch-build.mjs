import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { businessProfile, publishedPolicyDigests } from '../src/data/business.ts';

const keys = ['privacidad','terminos','envios','devoluciones','cancelaciones','garantias','contacto'];
const origin = 'https://shop.example.invalid';
const verifiedSku = 'QA-SEO-VERIFIED';
const media = 'a1234567-1111-4111-8111-111111111111';
const row = { sku: verifiedSku, name: 'Producto sintético & verificado', description: 'Descripción sintética <script> aislada para SEO.', price_cents: 1400,
  stock_demo: 0, category_id: 'componentes', catalog_status: 'verified', product_specifications: [], product_media: [{ id: media, position: 0,
    cloud_name: 'fixture', public_id: 'electroshop/production/a2234567-1111-4111-8111-111111111111/' + media, asset_id: 'fixture-asset-0123456789',
    resource_type: 'image', version: 1, format: 'webp', width: 400, height: 300, bytes: 1024, alt_text: 'Prueba de fotografía' }] };
let catalogRequests = 0;
const remote = createServer((request, response) => {
  assert.match(request.url ?? '', /^\/rest\/v1\/products\?/);
  catalogRequests++;
  response.setHeader('content-range', '0-1/2');
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify([row, { ...row, sku: 'QA-SEO-REFERENCE', catalog_status: 'reference' }]));
});
await new Promise(done => remote.listen(0, '127.0.0.1', done));
const cache = resolve('node_modules/.cache');
await mkdir(cache, { recursive: true });
const root = await mkdtemp(resolve(cache,'launch-build-'));
assert.ok(root.startsWith(cache + sep + 'launch-build-'));
const exec = promisify(execFile);
const profile = { legalName: 'Comercio Sintético SEO', address: 'Domicilio ficticio de fixture', rfc: 'ABC010101AA1', supportEmail: 'support@example.invalid',
  supportPhone: '+525555550123', privacyEmail: 'privacy@example.invalid', policies: Object.fromEntries(keys.map(key => [key,
    { version: 'qa-1', sections: [{ heading: 'Prueba sintética', paragraphs: ['Contenido exclusivo para probar el build.'] },
      { heading: 'Versión de la prueba', paragraphs: ['Sin contacto ni operación externa.'] }] }])) };
const approved = { APP_BASE_URL: origin, PUBLIC_SITE_URL: origin, PUBLIC_INDEXING_ENABLED: 'true', PUBLIC_CATALOG_MODE: 'supabase',
  PUBLIC_SUPABASE_URL: 'http://127.0.0.1:' + remote.address().port, PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_qa_seo_fixture',
  BUSINESS_POLICIES_APPROVED: 'true', BUSINESS_PROFILE_JSON: JSON.stringify(profile), COMMERCE_POLICY_FIXTURE: 'false' };

async function build(name, env) {
  const start = performance.now();
  const destination = resolve(root, name);
  await exec(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--outDir', destination], {
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1', ...env }, timeout: 90000,
  });
  globalThis.console.log(name + ' build ' + Math.round(performance.now() - start) + ' ms');
  return destination;
}
const read = (dir, file) => readFile(resolve(dir, file), 'utf8');

let browser;
let demoServer;
try {
  const demo = await build('demo', { PUBLIC_CATALOG_MODE: 'demo', PUBLIC_INDEXING_ENABLED: 'false', PUBLIC_SITE_URL: '', BUSINESS_POLICIES_APPROVED: 'false', CONTEXT: 'dev' });
  assert.match(await read(demo, 'robots.txt'), /Disallow: \/\s*$/);
  assert.doesNotMatch(await read(demo, 'sitemap.xml'), /<loc>/);
  assert.equal(JSON.parse(await read(demo, 'commerce-settings.json')).enabled, false);
  for (const key of keys) {
    const html = await read(demo, key + '/index.html');
    assert.match(html, /Borrador pendiente de aprobación/);
    assert.match(html, /noindex, nofollow/);
  }
  const stage = await build('stage', { ...approved, CONTEXT: 'deploy-preview' });
  assert.match(await read(stage, 'index.html'), /noindex, nofollow/);
  assert.doesNotMatch(await read(stage, 'sitemap.xml'), /<loc>/);
  assert.equal(catalogRequests, 0);
  const production = await build('approved-fixture', { ...approved, CONTEXT: 'production' });
  const product = await read(production, 'productos/' + verifiedSku + '/index.html');
  assert.match(product, /rel="canonical" href="https:\/\/shop\.example\.invalid\/productos\/QA-SEO-VERIFIED\/"/);
  assert.match(product, /"@type":"Product"/);
  assert.match(product, /"@type":"BreadcrumbList"/);
  assert.doesNotMatch(product, /"offers"|"ratingValue"|"aggregateRating"|"availability"/);
  const seo = await read(production, 'sitemap.xml');
  assert.match(seo, /QA-SEO-VERIFIED/);
  assert.doesNotMatch(seo, /QA-SEO-REFERENCE|\/admin|\/checkout|\/pedido|\/producto\?/);
  for (const privatePage of ['admin','checkout','carrito','pedido','pedido/retorno','pedido/recuperar','producto']) {
    assert.match(await read(production, privatePage + '/index.html'), /noindex, nofollow/);
  }
  const business = businessProfile(approved);
  const checkout = await read(production, 'checkout/index.html');
  const hashes = Object.values(await publishedPolicyDigests(business.policies, business));
  assert.match(checkout, /publishedDigests/);
  assert.ok(hashes.every(hash => checkout.includes(hash)));
  assert.match(await read(production, '_headers'), /\/pedido\/\*\s+Cache-Control: private, no-store\s+Referrer-Policy: no-referrer\s+X-Robots-Tag: noindex, nofollow/);
  assert.match(await read(production, 'index.html'), /"@type":"Organization"/);

  demoServer = createServer(async (request, response) => {
    try {
      const url = new globalThis.URL(request.url, 'http://127.0.0.1');
      let path = resolve(demo, '.' + url.pathname);
      if (path !== demo && !path.startsWith(demo + sep)) throw new Error('invalid test path');
      if ((await stat(path)).isDirectory()) path = resolve(path,'index.html');
      response.setHeader('content-type', path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html');
      response.end(await readFile(path));
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise(done => demoServer.listen(0, '127.0.0.1', done));
  const demoOrigin = 'http://127.0.0.1:' + demoServer.address().port;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const tab = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await tab.route('**/*', route => new globalThis.URL(route.request().url()).origin === demoOrigin ? route.continue() : route.abort());
  for (const theme of ['light','dark']) {
    await tab.addInitScript(value => globalThis.localStorage.setItem('electroshop-theme', value), theme);
    for (const key of keys) {
      assert.equal((await tab.goto(demoOrigin + '/' + key + '/')).status(), 200);
      assert.equal(await tab.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
      await tab.addScriptTag({ content: axe.source });
      assert.deepEqual(await tab.evaluate(async () => (await globalThis.axe.run()).violations.map(item => item.id)), [], key + ' ' + theme);
    }
  }
  const blocks = await readdir(resolve(demo, '_astro'));
  const bytes = (await Promise.all(blocks.filter(name => name.endsWith('.js')).map(async name => (await stat(resolve(demo,'_astro',name))).size))).reduce((a,b) => a+b,0);
  globalThis.console.log('PASS: DEMO, protected staging, synthetic approved production, canonical catalog, private routes, all seven policy routes with Edge/axe. DEMO JavaScript ' + bytes + ' bytes uncompressed across build chunks.');
} finally {
  await browser?.close();
  if (demoServer) await new Promise(done => demoServer.close(done));
  await new Promise(done => remote.close(done));
  await rm(root, { recursive: true, force: true });
}
