begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(10);

create function pg_temp.refresh(p_action text default 'claim', p_op uuid default 'ca000000-0000-4000-8000-000000000001')
returns text language sql as $$ select public.catalog_refresh_job(p_action,p_op)->>'state' $$;
select is(pg_temp.refresh(),'unchanged','No eligible catalog in a clean installation');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
  ('ca000000-0000-4000-8000-000000000002','QA-CATALOG-FRESH','Fixture','Synthetic','componentes',125,true,'verified');
select is(pg_temp.refresh(),'unchanged','Verified product with no production photo cannot trigger a build');
insert into public.product_media(id,product_id,position,cloud_name,public_id,asset_id,resource_type,version,format,width,height,bytes,alt_text)
values('ca000000-0000-4000-8000-000000000003','ca000000-0000-4000-8000-000000000002',0,'fixture',
  'electroshop/production/ca000000-0000-4000-8000-000000000002/ca000000-0000-4000-8000-000000000003',
  'synthetic-catalog-asset','image',1,'jpg',20,20,200,'Foto de prueba');
select is(pg_temp.refresh(),'claimed','First verified indexable product triggers a claim');
select is(pg_temp.refresh(),'cooldown','Concurrent or duplicate call is debounced');
select is(pg_temp.refresh('submitted','ca000000-0000-4000-8000-000000000004'),'stale','A different operation cannot close the claim');
select is(pg_temp.refresh('submitted'),'submitted','Current claim records hook acceptance');
update electroshop_private.catalog_refresh_state set attempted_at=clock_timestamp()-interval '16 minutes';
update public.products set stock_demo=20 where sku='QA-CATALOG-FRESH';
select is(pg_temp.refresh(),'unchanged','Ordinary stock updates do not affect catalog digest');
update public.products set description='Revised synthetic catalog copy' where sku='QA-CATALOG-FRESH';
select is(pg_temp.refresh(),'claimed','Published content updates can trigger a build');
select is(pg_temp.refresh('failed'),'failed','A failing hook remains operationally independent from the product update');
select is(pg_temp.refresh(),'cooldown','Failures preserve the build cooldown');
select * from finish();
rollback;
