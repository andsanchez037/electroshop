import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { URL } from 'node:url';
import { completeTap, isLocalDocker } from './db-test-results.mjs';

const docker = (args, input) => spawnSync('docker', args, {
  input, encoding: 'utf8', timeout: 30000, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
});
const isolate = process.argv[2] === '--isolated-qa';
assert.equal(process.argv.length, isolate ? 3 : 2);
const endpoint = docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
assert.equal(endpoint.status, 0);
assert.ok(isLocalDocker(process.env.DOCKER_HOST || endpoint.stdout.trim()), 'Local Docker required');
const project = isolate ? 'electroshop-cp012-qa' : 'electroshop-local';
const container = 'supabase_db_' + project;
const labels = docker(['inspect', '--format', '{{ index .Config.Labels "com.supabase.cli.project" }}', container]);
assert.equal(labels.status, 0);
assert.equal(labels.stdout.trim(), project);

const args = (db) => ['exec', '-i', container, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db];
function sql(db, input, description) {
  const result = docker(args(db), input);
  assert.equal(result.status, 0, description + ': ' + (result.stderr ?? '').match(/ERROR:[^\r\n]+/)?.[0]);
  return result.stdout.trim().replace(/\r/g, '');
}
const auth = docker(['exec', container, 'pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only', '--schema=auth', '--no-owner']);
assert.equal(auth.status, 0, 'Supabase Auth schema-only dump failed');
const migrations = new URL('../../supabase/migrations/', import.meta.url);
const files = readdirSync(migrations).filter(name => /^\d{14}_.+\.sql$/.test(name)).sort();
const seed = readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8');
const correction = '20261201145926_commercial_review_corrections.sql';
const accepted = '20261202055758_checkout_exception_merchant_guard.sql';
const shippingTests = new URL('../../supabase/tests/database/shipping_manual.test.sql', import.meta.url);
const notificationTests = new URL('../../supabase/tests/database/notifications.test.sql', import.meta.url);
const privacyTests = new URL('../../supabase/tests/database/privacy_launch.test.sql', import.meta.url);
const catalogTests = new URL('../../supabase/tests/database/catalog_refresh.test.sql', import.meta.url);
const cp014 = '20261203040205_privacy_policy_launch_controls.sql';
assert.ok(files.includes(correction));
const run = randomBytes(6).toString('hex');
const product = randomUUID();
const payment = '9900811';
const tokens = Array.from({ length: 3 }, () => randomBytes(32).toString('hex'));
const keys = Array.from({ length: 3 }, () => randomUUID());
const guest = index => "public.commercial_guest('get','" + tokens[index] + "',null,null,null)";
const reference = index => '(' + guest(index) + "->>'reference')";
const preference = index => 'qa-migration-pref-' + index;
const observation = (event, index, amount, merchantOrder, id = payment) =>
  "select public.checkout_pro_verified_observation('test','mercadopago','" + event + "','" + id + "'," +
  reference(index) + ',' + reference(index) + ",'" + preference(index) + "','" + merchantOrder +
  "','approved'," + amount + ",0,'MXN',clock_timestamp(),null);";
const inventory = "select physical||':'||reserved from electroshop_private.inventory where product_id='" + product + "';";
const state = "select (" + guest(0) + "->>'payment') || ':' || (" + guest(1) + "->>'payment'); " + inventory;

function reserve(db, count) {
  sql(db, "begin; insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status)" +
    " values ('" + product + "','QA-MIGRATION','Synthetic fixture','Synthetic','componentes',125,true,'verified');" +
    "insert into electroshop_private.inventory(product_id,physical) values ('" + product + "'," + count + "); commit;", 'Fixture inventory');
  for (let i = 0; i < count; i++) {
    const token = tokens[i];
    sql(db, "select public.checkout_pro_attempt('claim','" + token + "','" + keys[i] +
      "','{\"method\":\"pickup\",\"name\":\"Fixture\",\"email\":\"buyer@example.invalid\",\"items\":[{\"sku\":\"QA-MIGRATION\",\"quantity\":1}]}'" +
      ",'{\"pickup\":true,\"reservation_minutes\":20}',125,'mercadopago','test',null,null);" +
      "select public.checkout_pro_attempt('ready','" + token + "',null,null,null,null,'mercadopago','test','" +
      preference(i) + "','https://example.invalid/checkout/');", 'Fixture order and preference');
  }
}

async function race(db) {
  const tag = 'cp011-race-' + run;
  const first = spawn('docker', args(db), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const firstDone = once(first, 'close');
  let second;
  try {
    first.stdin.write("begin; set local idle_in_transaction_session_timeout='15s'; set local role service_role;\n" +
      observation('first', 0, 124, '801') + '\n');
    const [created] = await once(first.stdout, 'data', { signal: globalThis.AbortSignal.timeout(6000) });
    assert.equal(String(created).trim(), 'exception');
    second = spawn('docker', args(db), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const secondDone = once(second, 'close');
    let outcome = '';
    second.stdout.on('data', chunk => { outcome += String(chunk); });
    second.stdin.end("set application_name='" + tag + "'; set statement_timeout='10s'; set role service_role;\n" +
      observation('other', 1, 125, '802'));
    let locked = false;
    for (let i = 0; i < 20 && !locked; i++) {
      locked = sql(db, "select exists(select 1 from pg_stat_activity where application_name='" + tag +
        "' and wait_event_type='Lock' and wait_event='advisory');", 'Observe payment lock') === 't';
      if (!locked) await delay(100);
    }
    assert.ok(locked, 'The conflicting transaction must wait on the payment lock');
    first.stdin.end('commit;\n');
    assert.equal((await firstDone)[0], 0);
    assert.equal((await secondDone)[0], 0);
    assert.equal(outcome.trim(), 'exception');
    assert.equal(sql(db, state + "select count(*) from electroshop_private.payments where provider_id='" + payment +
      "'; select count(distinct order_id)||':'||count(*) from electroshop_private.payment_exceptions where provider_id='" +
      payment + "';", 'Conflicting orders and stock'), 'pending:pending\n2:2\n0\n1:2');
    assert.equal(sql(db, observation('other', 1, 125, '802') + observation('different-merchant', 0, 125, '802')
      + observation('correct', 0, 125, '801') + observation('correct', 0, 125, '801') + state,
    'Revalidated original association and duplicate delivery'), 'duplicate\nexception\nrecorded\nduplicate\napproved:pending\n1:1');
  } finally {
    first.stdin.destroy();
    second?.stdin.destroy();
    await firstDone;
    if (second && second.exitCode === null) second.kill();
  }
}

async function raceCart(db) {
  sql(db, "insert into public.products(sku,name,description,category_id,price_cents,is_active,catalog_status)" +
    " values ('QA-RACE-A','Synthetic A','Fixture','componentes',125,true,'verified')," +
    "('QA-RACE-B','Synthetic B','Fixture','componentes',125,true,'verified');" +
    "insert into electroshop_private.inventory(product_id,physical) select id,2 from public.products where sku in ('QA-RACE-A','QA-RACE-B');",
  'Create scarce stock for a mixed cart');
  const reserve = () => "select public.commercial_guest('create','" + randomBytes(32).toString('hex') + "','" + randomUUID() +
    "','{\"method\":\"pickup\",\"name\":\"Fixture\",\"email\":\"buyer@example.invalid\",\"items\":[{\"sku\":\"QA-RACE-A\",\"quantity\":2},{\"sku\":\"QA-RACE-B\",\"quantity\":1}]}'," +
    "'{\"pickup\":true,\"reservation_minutes\":20}')->>'reference';";
  const tag = 'mixed-cart-race-' + run;
  const first = spawn('docker', args(db), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const firstDone = once(first, 'close');
  let second;
  try {
    first.stdin.write("begin; set local idle_in_transaction_session_timeout='15s'; set local role service_role;\n" + reserve() + '\n');
    const [firstOutcome] = await once(first.stdout, 'data', { signal: globalThis.AbortSignal.timeout(6000) });
    assert.match(String(firstOutcome).trim(), /^ES-[A-F0-9]{16}$/);
    second = spawn('docker', args(db), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const secondDone = once(second, 'close');
    let denial = '';
    second.stderr.on('data', chunk => { denial += String(chunk); });
    second.stdin.end("set application_name='" + tag + "'; set statement_timeout='10s'; \\set VERBOSITY verbose\n" +
      'set role service_role;\n' + reserve());
    let waiting = false;
    for (let i = 0; i < 20 && !waiting; i++) {
      waiting = sql(db, "select exists(select 1 from pg_stat_activity where application_name='" + tag + "' and wait_event_type='Lock');",
        'Observe contended inventory row') === 't';
      if (!waiting) await delay(100);
    }
    assert.ok(waiting, 'The second checkout must wait for the held inventory');
    first.stdin.end('commit;\n');
    assert.equal((await firstDone)[0], 0);
    assert.equal((await secondDone)[0], 3);
    assert.match(denial, /ERROR:\s+P0003/);
    assert.equal(sql(db, "select p.sku||':'||i.physical||':'||i.reserved from electroshop_private.inventory i join public.products p on p.id=i.product_id" +
      " where p.sku in ('QA-RACE-A','QA-RACE-B') order by p.sku;", 'Verify no partial reservation in competing cart'),
    'QA-RACE-A:2:2\nQA-RACE-B:2:1');
    globalThis.console.log('PASS: concurrent checkout of the same two SKUs produced one reservation and no partial allocation.');
  } finally {
    first.stdin.destroy();
    second?.stdin.destroy();
    await firstDone;
    if (second && second.exitCode === null) second.kill();
  }
}

for (const mode of ['fresh', 'upgrade']) {
  const db = 'cp011_' + mode + '_' + run;
  assert.match(db, /^cp011_(fresh|upgrade)_[0-9a-f]{12}$/);
  sql('postgres', 'create database ' + db + ' template template0;', 'Create scratch database');
  try {
    sql(db, 'create schema extensions; create extension pgcrypto with schema extensions;' +
      'grant usage on schema extensions to anon,authenticated,service_role;', 'Bootstrap local Supabase extensions');
    sql(db, auth.stdout.replace(/^ALTER DEFAULT PRIVILEGES .+;\r?$/gm, ''), 'Bootstrap Auth schema');
    assert.equal(sql(db, "select to_regclass('public.products') is null;", 'Verify empty application schema'), 't');
    let legacyTracking;
    let previousCP014;
    let originalCatalog;
    for (const file of files) {
      if (mode === 'upgrade' && file === '20261201053814_commercial_catalog.sql') {
        sql(db, "insert into public.categories(id,name) values ('qa-preservation','Synthetic category');" +
          "insert into public.products(sku,name,description,category_id,price_cents,stock_demo,is_active) values " +
          "('ES-C001','Reference fixture','Un conjunto ficticio de 20 resistencias para explorar divisores de voltaje en prácticas académicas.','qa-preservation',123,7,true)," +
          "('ES-C002','Edited fixture','Descripción editada por el operador; producto DEMO ficticio.','qa-preservation',456,3,true);",
        'Prepare reference and operator-edited descriptions before the commercial migration');
        originalCatalog = sql(db, "select row_to_json(p)::text from (select id,sku,name,description,category_id,price_cents,stock_demo,is_active from public.products order by sku) p;",
          'Save the existing reference catalog');
      }
      sql(db, readFileSync(new URL(file, migrations), 'utf8'), file);
      if (mode === 'upgrade' && file === '20261201053814_commercial_catalog.sql') {
        assert.equal(sql(db, "select row_to_json(p)::text from (select id,sku,name,description,category_id,price_cents,stock_demo,is_active from public.products order by sku) p;",
          'Compare existing reference and operator-edited products'), originalCatalog);
        assert.equal(sql(db, "select bool_and(catalog_status='reference') from public.products;", 'Existing products remain reference'), 't');
        sql(db, "delete from public.products where category_id='qa-preservation'; delete from public.categories where id='qa-preservation';", 'Remove isolated fixtures');
        globalThis.console.log('PASS: reference and operator-edited descriptions, disclosure, IDs, prices, stock and categories survive the commercial catalog upgrade.');
      }
      if (mode === 'upgrade' && file === correction) {
        sql(db, seed, 'Reference catalog');
        reserve(db, 3);
        assert.equal(sql(db, observation('legacy-invalid', 0, 124, '801') +
          observation('legacy-approved', 2, 125, '803', '9900812'), 'Pre-upgrade ledger and exception'), 'exception\nrecorded');
      }
      if (mode === 'upgrade' && file === accepted) legacyTracking = JSON.parse(sql(db, 'select ' + guest(2), 'Save CP-011 tracking projection'));
      if (mode === 'upgrade' && file === cp014) {
        sql(db, "insert into electroshop_private.policy_versions(document,version,fixture,sha256) values('privacidad','qa-approved-v1',false,repeat('a',64));",
          'Register an approved historical version on the CP-014 schema');
        previousCP014 = JSON.parse(sql(db, 'select ' + guest(2), 'Save the previous CP-014 tracking projection'));
      }
    }
    if (mode === 'fresh') {
      sql(db, seed, 'Reference catalog');
      assert.equal(sql(db, 'select count(*) from public.products; select count(*) from public.categories;', 'Verify catalog seed'), '420\n4');
      for (const [file, count] of [['catalog_rls',53],['admin_access',16],['commercial_catalog',27],['commercial_orders',37],
        ['checkout_pro',28],['commercial_admin',44],['commercial_corrections',72]]) {
        const tests = new URL('../../supabase/tests/database/' + file + '.test.sql', import.meta.url);
        const tap = sql(db, readFileSync(tests, 'utf8'), 'Clean schema pgTAP ' + file);
        assert.ok(completeTap(tap, count), file + ' ' + tap.split('\n').filter(line => /not ok|planned|failed/i.test(line)).join('\n'));
      }
      reserve(db, 2);
      await race(db);
      await raceCart(db);
      globalThis.console.log('PASS: ' + files.length + ' migrations from an empty application schema; seed 16/4; pgTAP baseline 277/277; concurrent payment race and deduplication.');
    } else {
      assert.ok(legacyTracking);
      const result = JSON.parse(sql(db, 'select ' + guest(2), 'Verify tracking after shipping migration'));
      assert.deepEqual(result, previousCP014);
      assert.equal(sql(db, "select sha256=repeat('a',64) and requires_reversion and published_sha256 is null from electroshop_private.policy_versions where version='qa-approved-v1';",
        'Verify historical policy version and new revision requirement'), 't');
      globalThis.console.log('PASS: upgrade directly across the previous CP-014 schema preserved the guest projection and approved historical digest.');
      const { shipping, ...tracking } = result;
      assert.equal(shipping, null);
      assert.deepEqual(tracking, legacyTracking);
      assert.equal(sql(db, state + "select " + guest(2) + "->>'payment'; select count(*) from electroshop_private.payment_exceptions where provider_id='" +
        payment + "' and merchant_order_id is null; select merchant_order_id from electroshop_private.payments where provider_id='9900812';",
      'Upgrade retains capabilities, legacy exception, payment and inventory'), 'pending:pending\n2:2\napproved\n1\n803');
      assert.equal(sql(db, observation('after-upgrade-conflict', 1, 125, '802') + state +
        observation('after-upgrade-correct', 0, 125, '801') + state, 'Upgrade protects historical order binding'),
      'exception\npending:pending\n2:2\nrecorded\napproved:pending\n1:1');
      globalThis.console.log('PASS: both additive guard migrations preserved existing guest access, ledger, exceptions and inventory; prior association remains enforceable.');
    }
    const shippingTap = sql(db, readFileSync(shippingTests, 'utf8'), 'Shipping pgTAP (' + mode + ')');
    assert.ok(completeTap(shippingTap, 101), shippingTap.split('\n').filter(line => /not ok|planned|failed/i.test(line)).join('\n'));
    globalThis.console.log('PASS: shipping pgTAP 101/101 (' + mode + ').');
    const notificationTap = sql(db, readFileSync(notificationTests, 'utf8'), 'Notifications pgTAP (' + mode + ')');
    assert.ok(completeTap(notificationTap, 29), notificationTap.split('\n').filter(line => /not ok|planned|failed/i.test(line)).join('\n'));
    globalThis.console.log('PASS: notifications pgTAP 29/29 (' + mode + ').');
    const privacyTap = sql(db, readFileSync(privacyTests, 'utf8'), 'Privacy pgTAP (' + mode + ')');
    assert.ok(completeTap(privacyTap, 40), privacyTap.split('\n').filter(line => /not ok|planned|failed/i.test(line)).join('\n'));
    globalThis.console.log('PASS: privacy pgTAP 40/40 (' + mode + ').');
    const catalogTap = sql(db, readFileSync(catalogTests, 'utf8'), 'Catalog refresh pgTAP (' + mode + ')');
    assert.ok(completeTap(catalogTap, 10), catalogTap.split('\n').filter(line => /not ok|planned|failed/i.test(line)).join('\n'));
    globalThis.console.log('PASS: catalog refresh pgTAP 10/10 (' + mode + ').');
  } finally {
    sql('postgres', 'drop database ' + db + ' with (force);', 'Remove isolated test database');
  }
}
