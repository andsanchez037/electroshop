import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { categories, products } from '../src/data/catalog.ts';

const quote = value => `'${value.replaceAll("'", "''")}'`;
const target = new URL('../../supabase/seed.sql', import.meta.url);
const sql = `-- Generado desde web/src/data/catalog.ts. DEMO; sin usuarios ni administradores.
-- Regenerar: cd web && npm run seed:generate. Revisar antes de aplicar SQL.
begin;
insert into public.categories (id, name, description, is_active) values
${categories.map(c => `  (${quote(c.id)}, ${quote(c.name)}, ${quote(c.description)}, true)`).join(',\n')}
on conflict (id) do update set name = excluded.name, description = excluded.description, is_active = excluded.is_active;

insert into public.products (sku, name, description, category_id, price_cents, stock_demo, is_active) values
${products.map(p => `  (${quote(p.sku)}, ${quote(p.name)}, ${quote(p.description)}, ${quote(p.category)}, ${p.price_cents}, ${p.stock_demo}, true)`).join(',\n')}
on conflict (sku) do update set name = excluded.name, description = excluded.description,
  category_id = excluded.category_id, price_cents = excluded.price_cents,
  stock_demo = excluded.stock_demo, is_active = excluded.is_active
  where products.catalog_status = 'reference';
commit;
`;
// Carga para una base con datos: agrega lo que falta y nunca modifica filas existentes.
const added = products.slice(16);
const values = added.map(p => `  (${quote(p.sku)}, ${quote(p.name)}, ${quote(p.description)}, ${quote(p.category)}, ${p.price_cents}, ${p.stock_demo})`).join(',\n');
const load = `-- Generado por web/scripts/generate-seed.mjs. Agrega ${added.length} productos de referencia sin modificar los existentes.
-- Se puede ejecutar más de una vez. Reversión: revertir_catalogo.sql.
begin;
insert into public.products (sku, name, description, category_id, price_cents, stock_demo) values
${values}
on conflict (sku) do nothing;
commit;
-- Resultado esperado: faltantes = 0.
select (select count(*) from public.products) as total_productos,
  ${added.length} - (select count(*) from public.products where sku in (${added.map(p => quote(p.sku)).join(', ')})) as faltantes;
`;
const undo = `-- Generado por web/scripts/generate-seed.mjs. Quita solo las filas de cargar_catalogo.sql que nadie ha editado.
-- Si alguna ya tiene fotos, inventario o pedidos, la base rechaza la operación y no borra nada.
begin;
delete from public.products p using (values
${values}
) as v(sku, name, description, category_id, price_cents, stock_demo)
where p.sku = v.sku and p.name = v.name and p.description = v.description and p.category_id = v.category_id
  and p.price_cents = v.price_cents and p.stock_demo = v.stock_demo and p.is_active
  and p.catalog_status = 'reference' and p.brand is null and p.manufacturer_model is null
  and not exists (select 1 from public.product_specifications s where s.product_id = p.id);
commit;
select count(*) as total_productos from public.products;
`;
const outputs = [[target, sql], [new URL('../../supabase/cargar_catalogo.sql', import.meta.url), load],
  [new URL('../../supabase/revertir_catalogo.sql', import.meta.url), undo]];
if (process.argv.includes('--check')) {
  const current = await Promise.all(outputs.map(([file]) => readFile(file, 'utf8')));
  if (outputs.some(([, text], index) => current[index].replaceAll('\r\n', '\n') !== text)) {
    globalThis.console.error(`FAIL: los SQL del catálogo no coinciden con los ${products.length} productos de referencia.`);
    process.exitCode = 1;
  } else globalThis.console.log(`PASS: seed y carga reproducibles para los ${products.length} productos de referencia.`);
} else {
  for (const [file, text] of outputs) await writeFile(file, text, 'utf8');
  globalThis.console.log('SQL generado localmente; no se ejecutó contra ninguna base.');
}
