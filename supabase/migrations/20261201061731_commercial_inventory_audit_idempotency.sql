begin;
alter table electroshop_private.inventory_movements drop column operation_id;
alter table electroshop_private.commercial_audit add column operation_id uuid unique;
commit;
