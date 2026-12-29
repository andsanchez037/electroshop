import assert from 'node:assert/strict';
import { URL } from 'node:url';
import axe from 'axe-core';

const cartKey = 'electroshop-cart';
const sku = 'ES-D001';
const product = 'Placa de desarrollo Nova';

export async function exerciseShopping(browser, site, supabase, evidence, dark = false) {
  for (const width of [360, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const prohibited = [];
    const errors = [];
    let catalogReads = 0;
    page.on('pageerror', () => errors.push('pageerror'));
    page.on('console', message => { if (message.type() === 'error') errors.push('console'); });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const method = route.request().method();
      const catalog = supabase && url.origin === 'http://127.0.0.1:54321' && url.pathname === '/rest/v1/products';
      if ((url.origin === site && method === 'GET') || (catalog && ['GET', 'OPTIONS'].includes(method))) {
        if (catalog && method === 'GET') catalogReads++;
        return route.continue();
      }
      prohibited.push(method);
      return route.abort();
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const heading = name => page.getByRole('heading', { name, exact: true });
    async function accessibility() {
      assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), `Desbordamiento a ${width}px`);
      await page.addScriptTag({ content: axe.source });
      assert.deepEqual(await page.evaluate(async () => (await globalThis.axe.run()).violations.map(item => item.id)), []);
    }
    try {
      await page.goto(site);
      if (dark) await page.getByRole('combobox',{name:'Tema',exact:true}).selectOption('dark');
      if (width === 360) {
        const menu = page.locator('.mobile-nav');
        await menu.locator('summary').press('Enter');
        assert.ok(await menu.getByRole('link', { name: 'Desarrollo' }).isVisible());
        await menu.locator('summary').press('Enter');
      }
      await page.locator('#categorias').getByRole('link', { name: /^Desarrollo/ }).click();
      await heading(product).waitFor();
      if (width === 360) {
        const filters = page.locator('.filters');
        assert.equal(await filters.getByLabel('Categoría', { exact: true }).isVisible(), false);
        await filters.locator('summary').click();
        assert.equal(await filters.getByLabel('Categoría', { exact: true }).inputValue(), 'desarrollo');
      }
      const directAdd = button('Agregar al carrito: ' + product);
      await directAdd.click();
      const drawer = page.getByRole('dialog', { name: 'Tu carrito' });
      const closeDrawer = drawer.getByRole('button', { name: 'Cerrar carrito' });
      await drawer.getByRole('heading', { name: product }).waitFor();
      assert.equal(await closeDrawer.evaluate(element => element === globalThis.document.activeElement), true);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await drawer.evaluate(element => element.contains(globalThis.document.activeElement)), true);
      await accessibility();
      if (evidence) await page.screenshot({ path: `${evidence}/carrito-lateral-${dark?'oscuro-':''}${width}.png`, animations: 'disabled' });
      await drawer.getByRole('button', { name: 'Aumentar cantidad de ' + product }).click();
      await drawer.getByRole('group', { name: 'Cantidad de ' + product }).getByText('2', { exact: true }).waitFor();
      await drawer.getByRole('button', { name: 'Reducir cantidad de ' + product }).click();
      await drawer.getByRole('group', { name: 'Cantidad de ' + product }).getByText('1', { exact: true }).waitFor();
      await drawer.getByRole('button', { name: 'Eliminar ' + product + ' del carrito' }).click();
      await drawer.getByRole('heading', { name: 'Tu carrito está vacío' }).waitFor();
      await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden' });
      assert.equal(await directAdd.evaluate(element => element === globalThis.document.activeElement), true);
      await page.getByRole('link', { name: new RegExp(product) }).first().click();
      await heading(product).waitFor();
      assert.equal(await page.getByRole('list', { name: 'Vistas del producto' }).count(), 0);
      await page.getByLabel('Cantidad de ' + product).fill('2');
      await button('Agregar al carrito: ' + product).evaluate(element => {
        element.form.requestSubmit(element);
        element.form.requestSubmit(element);
      });
      await drawer.getByRole('heading', { name: product }).waitFor();
      await closeDrawer.click();
      await drawer.waitFor({ state: 'hidden' });
      await page.getByRole('link', { name: 'Carrito 2 artículos', exact: true }).waitFor();
      await page.getByRole('link', { name: 'Carrito 2 artículos', exact: true }).press('Enter');
      await drawer.getByRole('heading', { name: product }).waitFor();
      await drawer.getByRole('button', { name: 'Aumentar cantidad de ' + product }).click();
      await drawer.getByRole('group', { name: 'Cantidad de ' + product }).getByText('3', { exact: true }).waitFor();
      await closeDrawer.click();
      await page.getByRole('link', { name: 'Carrito 3 artículos', exact: true }).click();
      await drawer.getByRole('link', { name: 'Ver carrito', exact: true }).click();
      await heading(product).waitFor();
      await page.reload();
      await page.getByRole('link', { name: 'Carrito 3 artículos', exact: true }).waitFor();
      await heading(product).waitFor();

      // Another browser tab writes a previously valid selection with less current stock.
      const other = await context.newPage();
      await other.goto(site);
      await other.evaluate(({ key, sku }) => globalThis.localStorage.setItem(key,
        JSON.stringify({ version: 1, lines: [{ sku, quantity: 9 }] })), { key: cartKey, sku });
      await page.getByText(/Quedan 8 unidades/).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Continuar con el pedido' }).count(), 0);
      await button('Ajustar a 8').click();
      await page.getByRole('link', { name: 'Carrito 8 artículos' }).waitFor();
      await other.getByRole('link', { name: 'Carrito 8 artículos' }).waitFor();
      await other.close();
      await button('Reducir cantidad de ' + product).click();
      await page.getByRole('link', { name: 'Carrito 7 artículos' }).waitFor();
      await button('Aumentar cantidad de ' + product).click();
      await page.getByRole('link', { name: 'Carrito 8 artículos' }).waitFor();
      await button('Vaciar carrito').click();
      await button('Conservar carrito').press('Enter');
      await accessibility();
      await page.getByRole('link', { name: 'Continuar con el pedido' }).click();
      await button('Continuar a entrega').click();
      if (evidence) {
        await heading('Datos de entrega').waitFor();
        await page.evaluate(() => globalThis.scrollTo(0, 0));
        await page.screenshot({ path: `${evidence}/checkout-${dark?'oscuro-':''}${width}.png`, fullPage: true, animations: 'disabled' });
      }
      await button('Revisar datos').click();
      await page.getByLabel('Nombre de quien recibe').waitFor();
      assert.equal(await page.getByLabel('Nombre de quien recibe').getAttribute('aria-invalid'), 'true');
      await page.getByLabel('Nombre de quien recibe').fill('Persona ficticia');
      await page.getByLabel('Correo de ejemplo').fill('persona@example.test');
      if (width === 360) {
        const entries = { 'Código postal': '31000', Ciudad: 'Chihuahua', Estado: 'Chihuahua', 'Calle, número y colonia': 'Calle DEMO 123' };
        for (const [label, value] of Object.entries(entries)) await page.getByLabel(label, { exact: true }).fill(value);
      } else {
        await page.getByRole('radio', { name: /Recoger en tienda/ }).check();
        assert.equal(await page.getByLabel('Código postal').count(), 0);
      }
      await accessibility();
      const saved = await page.evaluate(() => Object.fromEntries(Object.entries(globalThis.localStorage)));
      // El historial solo contiene SKU de fichas abiertas; nunca datos de entrega.
      assert.deepEqual(JSON.parse(saved['electroshop-recent']), [sku]);
      const history = saved['electroshop-recent'];
      delete saved['electroshop-recent'];
      const settings = dark ? {'electroshop-theme':'dark'} : {};
      assert.deepEqual(saved, {...settings, [cartKey]: JSON.stringify({ version: 1, lines: [{ sku, quantity: 8 }] }) });
      assert.deepEqual(await page.evaluate(() => Object.keys(globalThis.sessionStorage).filter(key => key !== 'electroshop-catalog')), []);
      await button('Revisar datos').click();
      await page.getByText(width === 360 ? /Total revisado: \$2,091\.00 MXN/ : /Total revisado: \$1,992\.00 MXN/).waitFor();
      await button('Confirmar simulación').click();
      await heading('Simulación completada').waitFor();
      assert.equal(await page.getByText(/^DEMO-[A-F0-9-]{36}$/).count(), 1);
      await page.getByText('DEMO: no se procesó ninguna compra, pago ni pedido real.', { exact: true }).waitFor();
      assert.equal(await page.getByText(/persona@example\.test/).count(), 0);
      assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.entries(globalThis.localStorage))),{...settings,'electroshop-recent':history});
      assert.deepEqual(await page.evaluate(() => Object.keys(globalThis.sessionStorage).filter(key => key !== 'electroshop-catalog')), []);
      await accessibility();
      await page.reload();
      await heading('Tu carrito está vacío').waitFor();
      assert.deepEqual(errors, []);
      assert.deepEqual(prohibited, []);
      if (supabase) assert.ok(catalogReads >= 5, 'Se esperaban lecturas reales del catálogo');
      globalThis.console.log(`PASS: inicio, catálogo, ficha, panel de carrito, carrito y checkout ${supabase ? 'Supabase local' : 'simulado'} a ${width}px (${dark?'oscuro':'claro'}). Teclado, recarga, dos pestañas, ajuste, confirmación, axe y solo red permitida.`);
    } finally {
      await context.close();
    }
  }
}
