import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export function setupAdminFixture(sql) {
  const id = randomUUID();
  const address = 'admin-' + id.slice(0, 8) + '@example.invalid';
  const password = randomUUID() + 'Aa1!';
  sql("begin; insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data," +
    "confirmation_token,recovery_token,email_change_token_new,email_change,created_at,updated_at,email_change_token_current,reauthentication_token)" +
    "values ('00000000-0000-0000-0000-000000000000','" + id + "','authenticated','authenticated','" + address +
    "',extensions.crypt('" + password + "',extensions.gen_salt('bf')),now(),'{\"provider\":\"email\",\"providers\":[\"email\"]}','{}','','','','',now(),now(),'','');" +
    "insert into auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at) values ('" + id + "','" + id +
    "','{\"sub\":\"" + id + "\",\"email\":\"" + address + "\"}','email',now(),now());" +
    "insert into public.admin_users(user_id) values ('" + id + "'); commit;");
  return {
    id,
    async login(page, site) {
      await page.goto(site + '/admin');
      await page.getByLabel('Correo electrónico').fill(address);
      await page.getByLabel('Contraseña', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.getByRole('heading', { name: 'Productos del catálogo' }).waitFor();
    },
    revoke() { sql("delete from public.admin_users where user_id='" + id + "';"); },
    cleanup() { sql("delete from auth.users where id='" + id + "';"); },
  };
}

const nav = (page, name) => page.getByRole('navigation', { name: 'Navegación administrativa' }).getByRole('button', { name, exact: true });

export async function createVerifiedInventory(page, sku) {
  await page.getByRole('button', { name: 'Nuevo producto', exact: true }).click();
  await page.getByLabel('SKU', { exact: true }).fill(sku);
  await page.getByLabel('Nombre', { exact: true }).fill('Módulo de prueba comercial');
  await page.getByLabel('Descripción').fill('Fixture sintético para revisión local de pedidos.');
  await page.getByLabel('Precio en centavos MXN').fill('12500');
  await page.getByLabel('Stock demo', { exact: true }).fill('0');
  await page.getByLabel('Estado de la ficha').selectOption('verified');
  await page.getByRole('button', { name: 'Guardar producto' }).click();
  await page.getByRole('button', { name: 'Editar ' + sku }).waitFor();
  await nav(page, 'Inventario').click();
  await page.getByRole('button', { name: sku + ' · Módulo de prueba comercial' }).click();
  await page.getByLabel('Ajuste físico').fill('4');
  await page.getByLabel('Nuevo umbral (opcional)').fill('2');
  await page.getByLabel('Motivo del ajuste').fill('Entrada sintética verificada');
  await page.getByRole('button', { name: 'Guardar ajuste' }).click();
  await page.getByText('Ajuste guardado.', { exact: true }).waitFor();
  await page.getByText('4 físicas · 0 reservadas · 4 disponibles · Umbral 2').waitFor();
}

export async function verifyAdminFlow(page, reference, sku, capture) {
  await nav(page, 'Resumen').click();
  await page.getByText('Bruto verificado', { exact: true }).waitFor();
  await capture(page, 'resumen');
  await nav(page, 'Pedidos').click();
  await page.getByLabel('Referencia o nombre').fill(reference);
  await page.getByLabel('Estado de pago').selectOption('approved');
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await page.getByRole('button', { name: reference, exact: true }).waitFor();
  await capture(page, 'pedidos');
  await page.getByRole('button', { name: reference, exact: true }).click();
  await page.getByRole('heading', { name: 'Contacto y entrega' }).waitFor();
  assert.equal(await page.getByText('buyer@example.invalid', { exact: true }).count(), 1);
  await page.getByLabel('Acción', { exact: true }).selectOption('prepare');
  await page.getByRole('button', { name: 'Registrar acción' }).click();
  await page.getByText('En preparación', { exact: true }).first().waitFor();
  await page.getByLabel('Acción', { exact: true }).selectOption('ready_dispatch');
  await page.getByRole('button', { name: 'Registrar acción' }).click();
  await page.getByText('Listo para despacho', { exact: true }).first().waitFor();
  await capture(page, 'pedido-detalle');

  await nav(page, 'Inventario').click();
  await page.getByRole('button', { name: sku + ' · Módulo de prueba comercial' }).click();
  await page.getByRole('heading', { name: 'Movimientos de inventario' }).waitFor();
  await page.getByRole('table', { name: 'Movimientos de inventario' }).waitFor();
  await capture(page, 'inventario');

  await nav(page, 'Pagos').click();
  await page.getByRole('table', { name: 'Pagos verificados' }).waitFor();
  await capture(page, 'pagos');
  await nav(page, 'Clientes').click();
  await page.getByLabel('Correo o teléfono exacto').fill('buyer@example.invalid');
  await page.getByRole('button', { name: 'Buscar cliente' }).click();
  await page.getByRole('button', { name: reference, exact: true }).waitFor();
}

export async function adminRequest(page, payload, endpoint = 'commercial-admin') {
  return page.evaluate(async ({ data, name }) => {
    const session = JSON.parse(globalThis.sessionStorage.getItem('electroshop-admin-session-v2'));
    const result = await globalThis.fetch('/.netlify/functions/' + name, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify(data), cache: 'no-store',
    });
    return { status: result.status, body: await result.json() };
  }, { data: payload, name: endpoint });
}
