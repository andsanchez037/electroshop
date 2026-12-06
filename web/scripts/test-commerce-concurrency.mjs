import { spawn, spawnSync } from 'node:child_process';
import { randomUUID, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import process from 'node:process';
import assert from 'node:assert/strict';
import { isLocalDocker } from './db-test-results.mjs';

const docker = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 15000 });
const endpoint = docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
assert.equal(process.argv.length, 2);
assert.equal(endpoint.status, 0);
assert.ok(isLocalDocker(process.env.DOCKER_HOST || endpoint.stdout.trim()), 'Local Docker required');
const container = 'supabase_db_electroshop-local';
const args = ['exec', '-i', container, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'];
const labels = docker(['inspect', '--format', '{{ index .Config.Labels "com.supabase.cli.project" }}', container]);
assert.equal(labels.status, 0);
assert.equal(labels.stdout.trim(), 'electroshop-local');
const product = randomUUID();
const sku = 'QA-CP9-' + product.slice(0, 8).toUpperCase();
const tokens = [randomBytes(32).toString('hex'), randomBytes(32).toString('hex')];
const keys = [randomUUID(), randomUUID()];
const psql = (sql) => docker(args, sql);
const attempt = (index) =>
  "select public.commercial_guest('create','" + tokens[index] + "','" + keys[index] + "'," +
  "'{\"method\":\"pickup\",\"name\":\"Fixture\",\"email\":\"buyer@example.invalid\",\"items\":[{\"sku\":\"" + sku +
  "\",\"quantity\":1}]}','{\"pickup\":true,\"reservation_minutes\":20}');";
const orderIds = 'select id from electroshop_private.orders where idempotency_key in (' + keys.map((id) => "'" + id + "'").join(',') + ')';
let first;
let second;
try {
  assert.equal(psql("begin; insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status)" +
    " values ('" + product + "','" + sku + "','Fixture','Synthetic','componentes',125,true,'verified');" +
    "insert into electroshop_private.inventory(product_id,physical) values ('" + product + "',1); commit;").status, 0);
  first = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const firstDone = once(first, 'close');
  first.stdin.write("begin; set local idle_in_transaction_session_timeout='10s'; set local role service_role;\n" + attempt(0) + '\n');
  const [created] = await once(first.stdout, 'data', { signal: globalThis.AbortSignal.timeout(6000) });
  assert.match(String(created), /ES-[A-F0-9]{16}/);
  second = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const secondDone = once(second, 'close');
  let secondError = '';
  second.stderr.on('data', (part) => { secondError += String(part); });
  const tag = 'cp9-' + product;
  second.stdin.end("set application_name='" + tag + "'; set statement_timeout='10s'; set role service_role;\n" + attempt(1));
  let blocked = false;
  for (let poll = 0; poll < 20 && !blocked; poll++) {
    const query = psql("select coalesce(bool_or(wait_event_type='Lock'),false) from pg_stat_activity where application_name='" + tag + "';");
    assert.equal(query.status, 0);
    blocked = query.stdout.trim() === 't';
    if (!blocked) await delay(100);
  }
  assert.ok(blocked, 'Second reservation waits on the first transaction');
  first.stdin.end('commit;\n');
  assert.equal((await firstDone)[0], 0);
  assert.equal((await secondDone)[0], 3);
  assert.match(secondError, /ERROR:\s+Unavailable/);
  const state = psql("select physical||':'||reserved from electroshop_private.inventory where product_id='" + product +
    "'; select count(*) from (" + orderIds + ') o;');
  assert.equal(state.status, 0);
  assert.equal(state.stdout.trim().replace(/\r/g, ''), '1:1\n1');
  globalThis.console.log('PASS: Two PostgreSQL transactions raced for one unit. Exactly one reserved and committed.');
} finally {
  first?.stdin.destroy();
  second?.stdin.destroy();
  const cleanup = psql('begin; ' + ['inventory_movements', 'commercial_audit', 'reservations', 'order_items', 'order_contacts']
    .map((table) => 'delete from electroshop_private.' + table + ' where order_id in (' + orderIds + ');').join('') +
    'delete from electroshop_private.orders where id in (' + orderIds + "); delete from electroshop_private.inventory where product_id='" +
    product + "'; delete from public.products where id='" + product + "'; commit;");
  assert.equal(cleanup.status, 0, 'Synthetic fixture cleanup failed');
}
