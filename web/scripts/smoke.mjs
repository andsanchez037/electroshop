import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
import process from 'node:process';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { exerciseShopping } from './shopping-smoke.mjs';
import { filterProducts, products } from '../src/data/catalog.ts';

const allProducts = `${products.length} de ${products.length} productos`;
const byPrice = [...products].sort((a, b) => a.price_cents - b.price_cents);
const productCount = (...filters) => `${filterProducts(products, ...filters).length} de ${products.length} productos`;

// Servidor estático exclusivo del test. No despliega ni contacta servicios externos.
const root = resolve('dist');
const localSupabase = process.argv.includes('--supabase-local');
const screenshots = !process.argv.includes('--no-screenshots');
const commercialEvidence = screenshots && process.argv.includes('--cp008-evidence');
const reviewScreenshots = screenshots && (process.argv.includes('--review-screenshots') || commercialEvidence);
const widths = [360, 390, 768, 1024, 1440];
const evidence = commercialEvidence ? '../docs/evidencia/CP-008' : reviewScreenshots ? '../docs/evidencia/CP-007-final' : '../docs/evidencia/CP-007';
const site = 'http://127.0.0.1:4322';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new globalThis.URL(request.url, 'http://localhost').pathname);
    let file = resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Invalid path');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/html' });
    response.end(await readFile(resolve(root, '404.html')));
  }
});
await new Promise(done => server.listen(4322, '127.0.0.1', done));
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  const errors = [];
  const networkFailures = [];
  let outside = 0;
  await page.route('**/*', route => {
    const url = new globalThis.URL(route.request().url());
    const allowed = url.origin === site ||
      (localSupabase && url.origin === 'http://127.0.0.1:54321' && url.pathname === '/rest/v1/products');
    if (!allowed) outside++;
    return allowed ? route.continue() : route.abort();
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') networkFailures.push(request.resourceType());
  });
  page.on('response', response => {
    if (response.status() >= 400 && response.url() !== site + '/no-existe') networkFailures.push(response.status());
  });
  if (screenshots) await mkdir(evidence, { recursive: true });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const [route, label] of [['/', 'inicio'], ['/catalogo', 'catalogo'], ['/producto?sku=ES-D001', 'producto'], ['/acerca', 'acerca']]) {
      const response = await page.goto(`http://127.0.0.1:4322${route}`);
      assert.equal(response.status(), 200);
      if (label === 'catalogo') await page.getByText(allProducts).waitFor();
      if (label === 'producto') await page.getByRole('heading', { name: 'Placa de desarrollo Nova' }).waitFor();
      if (label === 'inicio') {
        await page.locator('.featured').scrollIntoViewIfNeeded();
        await page.locator('.home-products .product-card').first().waitFor();
        assert.equal(await page.locator('.home-products .product-card').count(), 4);
        await page.evaluate(() => globalThis.document.fonts.ready);
        assert.ok(await page.evaluate(() => globalThis.document.fonts.check('600 16px "Instrument Sans"')
          && globalThis.document.fonts.check('500 16px "JetBrains Mono"')));
      }
      assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true, `Desbordamiento ${label} ${width}`);
      await page.addScriptTag({ content: axe.source });
      const violations = await page.evaluate(async () => (await globalThis.axe.run()).violations);
      assert.deepEqual(violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })), [], `Accesibilidad ${label} ${width}`);
      if (screenshots && [360, 1440].includes(width) && (!reviewScreenshots || label !== 'acerca')) {
        await page.screenshot({ path: `${evidence}/${label}-${width}.png`, fullPage: true });
      }
    }
  }
  await page.goto('http://127.0.0.1:4322/');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').textContent(), 'Saltar al contenido');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'contenido');
  await page.getByRole('combobox', { name: 'Buscar por nombre o SKU' }).fill('es-d001');
  await page.getByRole('button', { name: 'Buscar en el catálogo' }).click();
  await page.getByText(productCount('es-d001')).waitFor();
  await page.getByLabel('Buscar por nombre o SKU', { exact: true }).fill('ES-C');
  await page.getByLabel('Categoría', { exact: true }).selectOption('componentes');
  await page.getByLabel('Solo disponibles', { exact: true }).check();
  await page.getByText(productCount('ES-C', 'componentes', true)).waitFor();
  await page.getByLabel('Buscar por nombre o SKU', { exact: true }).fill('inexistente');
  await page.getByRole('heading', { name: 'No encontramos coincidencias' }).waitFor();
  await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
  await page.getByText(allProducts).waitFor();
  await page.getByLabel('Ordenar').selectOption('price-asc');
  assert.match(await page.locator('.product-card').first().innerText(), new RegExp(byPrice[0].sku));
  await page.getByLabel('Ordenar').selectOption('price-desc');
  assert.match(await page.locator('.product-card').first().innerText(), new RegExp(byPrice.at(-1).sku));
  await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
  assert.equal(await page.getByLabel('Ordenar').inputValue(), '');
  await page.getByRole('link', { name: /Placa de desarrollo Nova/ }).click();
  await page.getByRole('heading', { name: 'Placa de desarrollo Nova' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Agregar al carrito/ }).isEnabled(), true);
  await page.reload();
  await page.getByRole('heading', { name: 'Placa de desarrollo Nova' }).waitFor();
  await page.goto('http://127.0.0.1:4322/producto?sku=INVALIDO');
  await page.getByRole('heading', { name: 'Producto no encontrado' }).waitFor();
  await exerciseReleaseRoutes(page, localSupabase);
  await exerciseThemes(page);
  assert.equal((await page.goto('http://127.0.0.1:4322/no-existe')).status(), 404);
  await page.getByRole('heading', { name: 'Página no encontrada' }).waitFor();
  assert.deepEqual(errors, [], 'Errores JS del navegador');
  assert.deepEqual(networkFailures, [], 'Fallos de red en rutas y recursos del escaparate');
  assert.equal(outside, 0, 'Solicitudes fuera de los orígenes de prueba');
  globalThis.console.log(`PASS: ${widths.join('/')} px, 4 rutas, axe, búsqueda, filtros, orden, SKU, teclado, fuentes y 404.`);
  await exerciseShopping(browser, site, localSupabase, reviewScreenshots ? evidence : undefined);
  await exerciseShopping(browser, site, localSupabase, commercialEvidence ? evidence : undefined, true);
} finally {
  await browser?.close();
  await new Promise(done => server.close(done));
}

async function exerciseThemes(page) {
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
  await page.goto(site);
  const color = expected => page.waitForFunction(value => globalThis.document.documentElement.dataset.theme === value, expected);
  await color('light');
  const select = page.getByRole('combobox',{name:'Tema',exact:true});
  await select.focus();
  await page.keyboard.press('ArrowDown');
  await color('dark');
  await page.reload();
  await color('dark');
  assert.equal(await select.inputValue(),'dark');
  await page.goto(site+'/catalogo');
  await color('dark');
  await select.selectOption('system');
  await page.emulateMedia({colorScheme:'light'});
  await color('light');
  await page.emulateMedia({colorScheme:'dark'});
  await color('dark');
  await page.reload();
  await color('dark');
  assert.equal(await select.inputValue(),'system');
  const pages = [['/','inicio'],['/catalogo','catalogo'],['/producto?sku=ES-D001','producto'],
    ['/carrito','carrito'],['/checkout','checkout-vacio'],['/admin','admin-acceso']];
  for (const width of widths) {
    await page.setViewportSize({width,height:900});
    for (const [route,label] of pages) {
      await page.goto(site+route);
      await color('dark');
      if (label === 'inicio') { await page.locator('.featured').scrollIntoViewIfNeeded(); await page.locator('.product-card').first().waitFor(); }
      if (label === 'catalogo') await page.getByText(allProducts).waitFor();
      if (label === 'producto') await page.getByRole('heading',{name:'Placa de desarrollo Nova',exact:true}).waitFor();
      if (label === 'admin-acceso') await page.locator('.admin-panel h2').waitFor();
      assert.ok(await page.evaluate(()=>globalThis.document.documentElement.scrollWidth<=globalThis.innerWidth),`${label} [dark] ${width}`);
      await page.addScriptTag({content:axe.source});
      const violations=await page.evaluate(async()=> (await globalThis.axe.run()).violations.map(item=>({rule:item.id,nodes:item.nodes.map(node=>node.target)})));
      assert.deepEqual(violations,[],`${label} [dark] ${width}`);
      if (commercialEvidence && [360,1440].includes(width) && ['inicio','catalogo','producto'].includes(label)) {
        await page.screenshot({path:`${evidence}/${label}-oscuro-${width}.png`,fullPage:true});
      }
    }
  }
  await select.selectOption('light');
  await color('light');
  globalThis.console.log('PASS: temas claro, oscuro y sistema; persistencia, rutas, cambios de SO, foco, contraste y cinco anchos.');
}

async function exerciseReleaseRoutes(page, localSupabase) {
  const routes = [
    ['/catalogo', () => page.getByText(allProducts), false],
    ['/producto?sku=ES-D001', () => page.getByRole('heading', { name: 'Placa de desarrollo Nova' }), false],
    ['/carrito', () => page.getByRole('heading', { name: 'Tu carrito está vacío' }), true],
    ['/checkout', () => page.getByRole('heading', { name: 'Tu carrito está vacío' }), true],
    ['/admin', () => page.getByRole('heading', { name: localSupabase ? 'Iniciar sesión' : 'No pudimos verificar la administración' }), true],
  ];
  let consoleErrors = 0;
  const onConsole = message => { if (message.type() === 'error') consoleErrors++; };
  page.on('console', onConsole);
  try {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const [route, ready, noIndex] of routes) {
        assert.equal((await page.goto(site + route))?.status(), 200);
        await ready().waitFor();
        assert.equal((await page.reload())?.status(), 200);
        await ready().waitFor();
        assert.equal(new globalThis.URL(page.url()).search, new globalThis.URL(site + route).search);
        assert.match(await page.title(), /Electro Shop/);
        assert.ok(await page.locator('meta[name="description"]').getAttribute('content'));
        assert.ok(await page.locator('meta[property="og:title"]').getAttribute('content'));
        assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), '/favicon.svg');
        assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 1, 'El build local requiere noindex en ' + route);
        assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), route);
        assert.equal(await page.getByRole('button', { name: 'Confirmar simulación' }).count(), 0);
        assert.equal(await page.getByRole('button', { name: 'Nuevo producto' }).count(), 0);
        if (noIndex) {
          await page.addScriptTag({ content: axe.source });
          assert.deepEqual(await page.evaluate(async () => (await globalThis.axe.run()).violations.map(item => item.id)), [], route);
        }
      }
    }
    const favicon = await page.request.get(site + '/favicon.svg');
    assert.equal(favicon.status(), 200);
    assert.match(favicon.headers()['content-type'] ?? '', /image\/svg\+xml/);
    assert.equal(consoleErrors, 0, 'Errores de consola en carga y recarga');
    globalThis.console.log(`PASS: carga y recarga de catálogo, SKU, carrito, checkout y admin a ${widths.join('/')} px; metadatos, favicon y consola.`);
  } finally {
    page.off('console', onConsole);
  }
}
