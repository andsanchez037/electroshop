// Auth real y CRUD SOLO Supabase local; jamás leer web/.env.local ni escribir remoto.
import { spawn, spawnSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import assert from 'node:assert/strict';
import process from 'node:process';
import { isLocalDocker } from './db-test-results.mjs';
import { createMediaHandler, readMediaConfig } from '../netlify/lib/catalog-media.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = (name, args, input) => spawnSync(name, args, { cwd: root, input, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
const sql = text => { const r = run('docker', ['exec', '-i', 'supabase_db_electroshop-local', 'psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], text); if (r.status !== 0) throw new Error('SQL local no completado; salida omitida.'); return r.stdout.trim(); };
const quote = value => `'${value.replaceAll("'", "''")}'`;
const adminId = '44444444-4444-4444-8444-444444444444'; const userId = '55555555-5555-4555-8555-555555555555';
const sku = 'CP004-LOCAL-QA'; const password = `${randomUUID()}Aa1!`;
const storageKey = 'electroshop-admin-session-v2';
const photoId = randomUUID();
let server, browser, lastPage, outDir, fixtures = false, phase = 'preflight';
const previewCache = resolve(root,'node_modules','.cache');
const apiStatuses = [];
let axeViolations = [];
const baselineSql = 'select json_build_object(\'products\',(select count(*) from public.products),\'users\',(select count(*) from auth.users),\'admins\',(select count(*) from public.admin_users));';
let baseline; let externalRequests = 0; const errors = []; let expectedFailure = false;
try {
  if (process.argv.length !== 2) throw new Error('Sin argumentos externos.');
  const endpoint = process.env.DOCKER_HOST || run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']).stdout?.trim();
  if (!isLocalDocker(endpoint ?? '')) throw new Error('Requiere Docker local.');
  const status = run('supabase', ['status', '--workdir', fileURLToPath(new URL('../../', import.meta.url)), '--output', 'json']);
  if (status.status !== 0) { globalThis.console.error('BLOCKED_EXTERNAL: Supabase local debe estar iniciado y migrado.'); process.exit(2); }
  const config = JSON.parse(status.stdout);
  assert.equal(config.API_URL, 'http://127.0.0.1:54321'); assert.match(config.PUBLISHABLE_KEY, /^sb_publishable_/);
  baseline = sql(baselineSql);
  assert.equal(sql(`select count(*) from auth.users where id in ('${adminId}','${userId}');`), '0');
  assert.equal(sql(`select count(*) from public.products where sku in ('${sku}','CP004-FORBIDDEN');`), '0');
  phase = 'local fixtures';
  sql(`begin;
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,confirmation_token,recovery_token,email_change_token_new,email_change,created_at,updated_at,email_change_token_current,reauthentication_token)
    values ('00000000-0000-0000-0000-000000000000','${adminId}','authenticated','authenticated','admin@electroshop.invalid',extensions.crypt(${quote(password)},extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}','','','','',now(),now(),'',''),
    ('00000000-0000-0000-0000-000000000000','${userId}','authenticated','authenticated','user@electroshop.invalid',extensions.crypt(${quote(password)},extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"role":"admin"}','','','','',now(),now(),'','');
    insert into auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at) values
    ('${adminId}','${adminId}','{"sub":"${adminId}","email":"admin@electroshop.invalid"}','email',now(),now()),
    ('${userId}','${userId}','{"sub":"${userId}","email":"user@electroshop.invalid"}','email',now(),now());
    insert into public.admin_users(user_id) values ('${adminId}'); commit;`);
  fixtures = true;
  phase = 'local static frontend';
  mkdirSync(previewCache,{recursive:true});
  outDir = mkdtempSync(join(previewCache,'cp008-admin-'));
  const astro = fileURLToPath(new URL('../node_modules/astro/bin/astro.mjs', import.meta.url));
  const env = { ...process.env, ELECTROSHOP_BROWSER_TEST:'1', PUBLIC_CATALOG_MODE: 'supabase',
    PUBLIC_SUPABASE_URL: config.API_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.PUBLISHABLE_KEY };
  const build = spawnSync(process.execPath,[astro,'build','--outDir',outDir],{cwd:root,env,windowsHide:true,stdio:'pipe',timeout:60000});
  assert.equal(build.status,0,'Build estático de administración no disponible');
  const marker=`qa-${photoId}.txt`;
  writeFileSync(join(outDir,marker),photoId);
  server = spawn(process.execPath,[astro,'preview','--ignore-lock','--outDir',outDir,'--host','127.0.0.1','--port','4323'],
    {cwd:root,env,windowsHide:true,stdio:'pipe'});
  server.stdout.resume(); server.stderr.resume();
  let ready = false;
  for (let i = 0; i < 80; i++) { if (server.exitCode !== null) break; try {
    const response=await globalThis.fetch('http://127.0.0.1:4323/'+marker);
    if (response.ok && await response.text()===photoId) { ready = true; break; }
  } catch { /* startup */ } await new Promise(done => globalThis.setTimeout(done, 500)); }
  assert.ok(ready, 'Frontend local no disponible');
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext();
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname)) { externalRequests++; return route.abort(); }
    if (u.origin === 'http://127.0.0.1:4323' && u.pathname === '/.netlify/functions/catalog-media') {
      assert.equal(u.searchParams.get('action'),'list');
      return route.fulfill({json:{media:[],operations:[]}});
    }
    return route.continue();
  });
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  lastPage = page;
  page.on('response', response => { const u = new URL(response.url()); if (u.port === '54321') apiStatuses.push({ endpoint: u.pathname, status: response.status() }); });
  page.on('console', m => {
    if (m.type() !== 'error' || expectedFailure) return;
    const location = m.location().url;
    const source = location ? new URL(location, 'http://127.0.0.1:4323').pathname : 'page';
    const kind = m.text().match(/AuthApiError|ReferenceError|TypeError|Failed to load resource|hydration|unique .key. prop|In HTML|cannot be a descendant/i)?.[0] ?? 'other';
    errors.push({phase,source,kind});
  });
  page.on('pageerror', () => { if (!expectedFailure) errors.push('javascript'); });
  await page.goto('http://127.0.0.1:4323/admin'); await page.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
  phase = 'login accessibility';
  const widths = [360, 390, 768, 1024, 1440];
  for (const width of widths) {
    phase = `login accessibility (${width}px)`;
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
    await page.addScriptTag({ content: axe.source });
    axeViolations = await page.evaluate(async () => (await globalThis.axe.run()).violations.map(v => ({id:v.id,targets:v.nodes.map(node=>node.target)})));
    assert.deepEqual(axeViolations, []);
  }
  const login = async (email, tab = page) => { await tab.getByLabel('Correo electrónico').fill(email); await tab.getByLabel('Contraseña', { exact: true }).fill(password); await tab.getByRole('button', { name: 'Entrar', exact: true }).click(); };
  phase = 'real failed login'; expectedFailure = true;
  await page.getByLabel('Correo electrónico').fill('user@electroshop.invalid'); await page.getByLabel('Contraseña', { exact: true }).fill('incorrect-fixture'); await page.getByRole('button', { name: 'Entrar', exact: true }).click(); await page.getByRole('alert').waitFor(); expectedFailure = false;
  phase = 'real non-admin login'; await login('user@electroshop.invalid'); await page.getByRole('heading', { name: 'Acceso no autorizado', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Nuevo producto', exact: true }).count(), 0);
  expectedFailure = true;
  const denied = await page.evaluate(async ({ key, storageKey }) => {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(storageKey));
    const response = await globalThis.fetch('http://127.0.0.1:54321/rest/v1/products', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${saved.access_token}` }, body: JSON.stringify({ sku: 'CP004-FORBIDDEN', name: 'Fixture', description: 'Fixture local', category_id: 'componentes', price_cents: 1 }) });
    return response.status;
  }, { key: config.PUBLISHABLE_KEY, storageKey });
  assert.equal(denied, 403); expectedFailure = false;
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click(); await page.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
  phase = 'real admin login'; await login('admin@electroshop.invalid'); await page.getByRole('button', { name: 'Nuevo producto', exact: true }).waitFor();
  phase = 'real tab isolation and reload';
  const [copy] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { globalThis.open('/admin'); })]);
  await copy.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
  assert.equal(await copy.evaluate(key => globalThis.sessionStorage.getItem(key), storageKey), null);
  await login('user@electroshop.invalid', copy);
  await copy.getByRole('heading', { name: 'Acceso no autorizado', exact: true }).waitFor();
  await page.reload(); await page.getByRole('button', { name: 'Nuevo producto', exact: true }).waitFor();
  phase = 'admin UI accessibility';
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth)); await page.addScriptTag({ content: axe.source }); axeViolations = await page.evaluate(async () => (await globalThis.axe.run()).violations.map(v => v.id)); assert.deepEqual(axeViolations, []); }
  phase = 'real create'; await page.getByRole('button', { name: 'Nuevo producto', exact: true }).click();
  await page.getByLabel('SKU', { exact: true }).fill(sku); await page.getByLabel('Nombre', { exact: true }).fill('Producto QA local'); await page.getByLabel('Descripción', { exact: true }).fill('Fixture efímero solo localhost.'); await page.getByLabel('Precio en centavos MXN').fill('12345'); await page.getByLabel('Categoría del producto').selectOption('desarrollo');
  await page.getByRole('button',{name:'Agregar especificación',exact:true}).click();
  await page.getByLabel('Nombre de especificación 1').fill('Medición de prueba');
  await page.getByLabel('Valor de especificación 1').fill('Fixture');
  axeViolations = await page.evaluate(async () => (await globalThis.axe.run()).violations.map(v => v.id)); assert.deepEqual(axeViolations, []);
  await page.getByRole('button', { name: 'Guardar producto', exact: true }).click(); await page.getByText('Producto guardado.', { exact: true }).waitFor(); await page.getByRole('heading', { name: 'Producto QA local', exact: true }).waitFor();
  phase = 'local Auth and DB with mocked Cloudinary';
  const fixtureProduct = sql(`select id from public.products where sku='${sku}';`);
  assert.equal(sql(`select value from public.product_specifications where product_id='${fixtureProduct}' and position=0;`),'Fixture');
  const access = await page.evaluate(key => JSON.parse(globalThis.sessionStorage.getItem(key)).access_token,storageKey);
  const mediaOrigin = 'http://127.0.0.1:4323';
  const file = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlH1xkAAAAASUVORK5CYII=','base64');
  const metadata = {asset_id:'fixture_local_1234',public_id:`electroshop/development/${fixtureProduct}/${photoId}`,resource_type:'image',type:'upload',
    width:1,height:1,format:'png',version:42,bytes:file.length};
  const calls = [];
  const media = createMediaHandler(readMediaConfig({MEDIA_APP_ORIGIN:mediaOrigin,MEDIA_SUPABASE_URL:config.API_URL,
    MEDIA_SUPABASE_PUBLISHABLE_KEY:config.PUBLISHABLE_KEY,MEDIA_SUPABASE_SERVER_KEY:config.SECRET_KEY || config.SERVICE_ROLE_KEY,
    CLOUDINARY_CLOUD_NAME:'fixture',CLOUDINARY_API_KEY:'fixture',CLOUDINARY_API_SECRET:'fixture',CLOUDINARY_MEDIA_ENV:'development'}),
  (target,init) => {
    const url = new URL(target);
    if (url.origin===config.API_URL) return globalThis.fetch(target,init);
    assert.equal(url.origin,'https://api.cloudinary.com');
    calls.push(url.pathname);
    return globalThis.Response.json(url.pathname.endsWith('/destroy') ? {result:'ok'} : metadata);
  });
  const sendMedia = (action,upload=false) => media(new globalThis.Request(
    mediaOrigin+'/.netlify/functions/catalog-media?product='+fixtureProduct+'&id='+photoId+'&action='+action,
    {method:'POST',headers:{origin:mediaOrigin,authorization:'Bearer '+access,'content-type':'image/png','x-photo-alt':'Fixture local'},body:upload?file:undefined}));
  assert.equal((await sendMedia('upload',true)).status,201);
  assert.equal(sql(`select count(*) from public.product_media where product_id='${fixtureProduct}' and id='${photoId}';`),'1');
  assert.equal((await sendMedia('remove')).status,200);
  assert.equal(sql(`select count(*) from public.product_media where product_id='${fixtureProduct}';`),'0');
  assert.equal(calls.length,3);
  globalThis.console.log('PASS: Function con identidad y PostgreSQL locales, proveedor simulado y carga/verificación/retiro.');
  phase = 'admin product table filters';
  await page.getByLabel('Buscar producto por nombre o SKU').fill(sku);
  await page.getByLabel('Filtrar categoría').selectOption('desarrollo');
  await page.getByLabel('Filtrar existencias').selectOption('empty');
  await page.getByText('1 resultado', { exact: true }).waitFor();
  await page.getByLabel('Filtrar existencias').selectOption('available');
  await page.getByText('No hay productos que mostrar.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Limpiar filtros', exact: true }).click();
  phase = 'real direct REST update/delete denied';
  const productId = sql(`select id from public.products where sku='${sku}';`);
  const unauthorized = await copy.evaluate(async ({ key, storageKey, productId }) => {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(storageKey));
    const url = `http://127.0.0.1:54321/rest/v1/products?id=eq.${productId}`;
    const headers = { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${saved.access_token}`, Prefer: 'return=representation' };
    return Promise.all(['PATCH', 'DELETE'].map(async method => {
      const response = await globalThis.fetch(url, { method, headers, body: method === 'PATCH' ? JSON.stringify({ price_cents: 1 }) : undefined });
      return response.status === 403 || (response.ok && (await response.json()).length === 0);
    }));
  }, { key: config.PUBLISHABLE_KEY, storageKey, productId });
  assert.deepEqual(unauthorized, [true, true]);
  assert.equal(sql(`select price_cents from public.products where sku='${sku}';`), '12345');
  await copy.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await copy.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Producto QA local', exact: true }).waitFor();
  await copy.close();
  phase = 'public stock display';
  const publicPage = await context.newPage();
  await publicPage.goto(`http://127.0.0.1:4323/producto?sku=${sku}`); await publicPage.getByRole('heading', { name: 'Producto QA local', exact: true }).waitFor(); assert.equal(await publicPage.locator('.detail-copy .stock').textContent(), 'Agotado');
  await publicPage.getByText('Medición de prueba',{exact:true}).waitFor();
  phase = 'real edit and visibility'; await page.getByRole('button', { name: `Editar ${sku}`, exact: true }).click(); await page.getByLabel('Precio en centavos MXN').fill('23456'); await page.getByLabel('Stock demo', { exact: true }).fill('3'); await page.getByLabel('Categoría del producto').selectOption('energia'); await page.getByLabel('Visibilidad del producto').selectOption('false'); await page.getByRole('button', { name: 'Guardar producto', exact: true }).click(); await page.getByText('Producto guardado.', { exact: true }).waitFor(); await page.getByRole('button', { name: `Editar ${sku}`, exact: true }).waitFor();
  assert.equal(sql(`select price_cents || ':' || stock_demo || ':' || category_id || ':' || is_active from public.products where sku='${sku}';`), '23456:3:energia:false');
  await publicPage.reload(); await publicPage.getByRole('heading', { name: 'Producto no encontrado', exact: true }).waitFor();
  phase = 'real delete'; await page.getByRole('button', { name: `Eliminar ${sku}`, exact: true }).click(); assert.equal(sql(`select count(*) from public.products where sku='${sku}';`), '1'); await page.getByRole('button', { name: 'Cancelar eliminación', exact: true }).click();
  await page.getByRole('button', { name: `Eliminar ${sku}`, exact: true }).click(); await page.getByRole('button', { name: 'Eliminar definitivamente', exact: true }).click(); await page.getByText('Producto eliminado.', { exact: true }).waitFor(); assert.equal(sql(`select count(*) from public.products where sku='${sku}';`), '0');
  phase = 'real revocation'; sql(`delete from public.admin_users where user_id='${adminId}';`); await page.bringToFront(); await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus'))); await page.getByRole('heading', { name: 'Acceso no autorizado', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click(); await page.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
  await page.waitForFunction(key => globalThis.sessionStorage.getItem(key) === null, storageKey);
  phase = 'expired session with rejected refresh';
  await login('user@electroshop.invalid'); await page.getByRole('heading', { name: 'Acceso no autorizado', exact: true }).waitFor();
  const expired = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
    Buffer.from('{"exp":1}').toString('base64url'), Buffer.from('fixture').toString('base64url')].join('.');
  await page.evaluate(({ key, origin, access_token }) => {
    globalThis.sessionStorage.setItem(key, JSON.stringify({ origin, access_token, refresh_token: 'invalid-local-refresh-fixture' }));
  }, { key: storageKey, origin: config.API_URL, access_token: expired });
  expectedFailure = true; await page.reload(); await page.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor(); expectedFailure = false;
  phase = 'public catalog count';
  await publicPage.goto('http://127.0.0.1:4323/catalogo');
  await publicPage.reload(); // Recargar omite la caché de cinco minutos.
  await publicPage.getByText('420 de 420 productos', { exact: true }).waitFor();
  phase = 'public search';
  await publicPage.getByLabel('Buscar por nombre o SKU', { exact: true }).fill('ES-D001');
  await publicPage.getByText('1 de 420 productos', { exact: true }).waitFor();
  phase = 'network and console accounting';
  assert.equal(externalRequests, 0); assert.deepEqual(errors, []);
  globalThis.console.log('PASS: Auth real local, aislamiento de pestañas y recarga, CRUD, filtros, REST no admin, revocación, catálogo anónimo y axe del login y listado a cinco anchos y del formulario. Sin peticiones externas.');
} catch {
  globalThis.console.error(`FAIL: admin local smoke en fase ${phase}; logs/credenciales omitidos.`);
  globalThis.console.error(JSON.stringify({ apiStatuses, axeViolations, externalRequests, errors, headings: await lastPage?.locator('h2').allTextContents(), alerts: await lastPage?.getByRole('alert').allTextContents() })); process.exitCode = 1;
} finally {
  await browser?.close();
  server?.kill();
  if (fixtures) {
    try { sql(`begin; delete from electroshop_private.product_media_operations where id='${photoId}';
      delete from public.product_media where id='${photoId}'; delete from electroshop_private.retired_media_ids where id='${photoId}';
      delete from public.products where sku in ('${sku}','CP004-FORBIDDEN'); delete from auth.users where id in ('${adminId}','${userId}'); commit;`); assert.equal(sql(baselineSql), baseline); globalThis.console.log('PASS: fixtures locales eliminados; recuentos originales restaurados.'); }
    catch { globalThis.console.error('FAIL: limpieza de fixtures locales pendiente; no tocar remoto.'); process.exitCode = 1; }
  }
  if (outDir && resolve(outDir).startsWith(previewCache+sep)) {
    try { rmSync(outDir,{recursive:true,force:true,maxRetries:3,retryDelay:150}); }
    catch { globalThis.console.error('FAIL: no se pudo retirar el build temporal de la prueba.'); process.exitCode=1; }
  }
}
