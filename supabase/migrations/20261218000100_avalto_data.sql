-- AVALTO database data layer. Run in a Supabase project.
-- The avalto schema is intended for a trusted database caller.
create schema if not exists avalto;

create table if not exists avalto.records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  entity text not null check (entity in ('wallet', 'transaction', 'budget', 'recurring', 'salary-distribution')),
  entity_id text not null check (length(entity_id) > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, entity, entity_id)
);

create table if not exists avalto.operations (
  owner_id uuid not null references auth.users(id) on delete cascade,
  operation_id text not null,
  request jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, operation_id)
);

create or replace function avalto.validate_record(
  p_entity text, p_id text, p_data jsonb
) returns void language plpgsql as $$
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Record must be an object';
  end if;
  if p_entity = 'salary-distribution' and p_id = 'salary-plan' then
    if jsonb_typeof(p_data->'allocations') is distinct from 'array'
       or jsonb_typeof(p_data->'income') is distinct from 'number'
       or coalesce(p_data->>'currency', '') not in ('MAD', 'EUR', 'USD')
       or (p_data->>'income')::numeric < 0 then
      raise exception 'Invalid salary plan';
    end if;
    return;
  end if;
  if p_data->>'id' is distinct from p_id then
    raise exception 'Record ID does not match operation';
  end if;
  if coalesce(p_data->>'currency', '') not in ('MAD', 'EUR', 'USD') then
    raise exception 'Unsupported currency';
  end if;
  case p_entity
    when 'wallet' then
      if coalesce(trim(p_data->>'name'), '') = ''
         or coalesce(p_data->>'type', '') not in ('Cash', 'Bank', 'Card', 'Savings')
         or jsonb_typeof(p_data->'openingBalance') is distinct from 'number'
         or (p_data->>'openingBalance')::numeric < 0 then
        raise exception 'Invalid wallet';
      end if;
    when 'transaction' then
      if coalesce(trim(p_data->>'title'), '') = ''
         or coalesce(trim(p_data->>'wallet'), '') = ''
         or coalesce(trim(p_data->>'category'), '') = ''
         or coalesce(p_data->>'kind', '') not in ('income', 'expense')
         or jsonb_typeof(p_data->'amount') is distinct from 'number'
         or (p_data->>'amount')::numeric <= 0
         or coalesce(p_data->>'date', '') = '' then
        raise exception 'Invalid transaction';
      end if;
      perform (p_data->>'date')::timestamptz;
    when 'budget' then
      if coalesce(trim(p_data->>'category'), '') = ''
         or jsonb_typeof(p_data->'limit') is distinct from 'number'
         or (p_data->>'limit')::numeric <= 0 then
        raise exception 'Invalid budget';
      end if;
    when 'recurring' then
      if coalesce(trim(p_data->>'title'), '') = ''
         or coalesce(trim(p_data->>'category'), '') = ''
         or jsonb_typeof(p_data->'amount') is distinct from 'number'
         or (p_data->>'amount')::numeric <= 0
         or coalesce(p_data->>'frequency', '') not in ('Monthly', 'Weekly')
         or jsonb_typeof(p_data->'dueDay') is distinct from 'number'
         or (p_data->>'dueDay')::numeric not between 1 and 31
         or jsonb_typeof(p_data->'active') is distinct from 'boolean' then
        raise exception 'Invalid recurring payment';
      end if;
    when 'salary-distribution' then
      if coalesce(p_data->>'transactionId', '') <> p_id
         or jsonb_typeof(p_data->'income') is distinct from 'number'
         or (p_data->>'income')::numeric <= 0
         or jsonb_typeof(p_data->'allocations') is distinct from 'array'
         or coalesce(p_data->>'date', '') = '' then
        raise exception 'Invalid salary distribution';
      end if;
      perform (p_data->>'date')::timestamptz;
    else
      raise exception 'Unknown entity';
  end case;
end;
$$;

-- Apply the queue format produced by utils/syncQueue.ts in one transaction.
-- A repeated operation ID returns its previous result. Conflicts retain local data.
create or replace function avalto.apply_operation(
  p_owner uuid, p_operation jsonb
) returns jsonb language plpgsql as $$
declare
  v_op text := p_operation->>'operationId';
  v_entity text := p_operation->>'entity';
  v_id text := p_operation->>'entityId';
  v_action text := p_operation->>'action';
  v_payload jsonb := p_operation->'payload';
  v_data jsonb;
  v_base jsonb;
  v_existing avalto.records%rowtype;
  v_previous avalto.operations%rowtype;
  v_found boolean;
  v_result jsonb;
begin
  if p_owner is null or coalesce(v_op, '') = '' or coalesce(v_id, '') = ''
     or coalesce(v_entity, '') not in ('wallet', 'transaction', 'budget', 'recurring', 'salary-distribution')
     or coalesce(v_action, '') not in ('create', 'update', 'delete') then
    raise exception 'Invalid operation';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  select * into v_previous from avalto.operations
    where owner_id = p_owner and operation_id = v_op;
  if found then
    if v_previous.request <> (p_operation - array['attempts', 'state', 'lastError']) then
      raise exception 'Operation ID was reused with different content';
    end if;
    return v_previous.result;
  end if;
  select * into v_existing from avalto.records
    where owner_id = p_owner and entity = v_entity and entity_id = v_id;
  v_found := found;
  if v_action = 'delete' then
    v_base := v_payload;
    if v_found and not v_existing.deleted and v_base is not null
       and v_base <> 'null'::jsonb and v_existing.data <> v_base then
      v_result := jsonb_build_object('status', 'conflict', 'entityId', v_id);
    else
      if v_found and not v_existing.deleted then
        update avalto.records set deleted = true, revision = revision + 1, updated_at = now()
          where owner_id = p_owner and entity = v_entity and entity_id = v_id;
      end if;
      v_result := jsonb_build_object('status', 'applied', 'entityId', v_id);
    end if;
  else
    v_data := case when jsonb_typeof(v_payload->'record') = 'object' then v_payload->'record' else v_payload end;
    v_base := v_payload->'baseSnapshot';
    perform avalto.validate_record(v_entity, v_id, v_data);
    if (v_action = 'update' and (not v_found or v_existing.deleted))
       or (v_found and not v_existing.deleted and v_existing.data <> v_data
           and ((v_action = 'create' and v_entity <> 'salary-distribution')
             or (v_base is not null and v_base <> 'null'::jsonb and v_existing.data <> v_base)))
       or (v_found and v_existing.deleted) then
      v_result := jsonb_build_object('status', 'conflict', 'entityId', v_id);
    else
      insert into avalto.records as existing(owner_id, entity, entity_id, data)
        values (p_owner, v_entity, v_id, v_data)
        on conflict (owner_id, entity, entity_id) do update
          set data = excluded.data, revision = existing.revision + 1, updated_at = now()
          where existing.data <> excluded.data;
      v_result := jsonb_build_object('status', 'applied', 'entityId', v_id);
    end if;
  end if;
  insert into avalto.operations(owner_id, operation_id, request, result)
    values (p_owner, v_op, p_operation - array['attempts', 'state', 'lastError'], v_result);
  return v_result;
end;
$$;

-- Initial import of the device's current records. Call once for an empty owner.
-- Input is an array of objects with entity, entityId and data properties.
create or replace function avalto.import_snapshot(
  p_owner uuid, p_records jsonb
) returns integer language plpgsql as $$
declare
  item jsonb;
  total integer := 0;
begin
  if p_owner is null or jsonb_typeof(p_records) is distinct from 'array' then
    raise exception 'Invalid snapshot';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  if exists (select 1 from avalto.records where owner_id = p_owner) then
    raise exception 'Owner already has records';
  end if;
  for item in select value from jsonb_array_elements(p_records) loop
    perform avalto.validate_record(item->>'entity', item->>'entityId', item->'data');
    insert into avalto.records(owner_id, entity, entity_id, data)
      values (p_owner, item->>'entity', item->>'entityId', item->'data');
    total := total + 1;
  end loop;
  return total;
end;
$$;

create or replace function avalto.get_snapshot(p_owner uuid)
returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'entity', entity, 'entityId', entity_id, 'data', data, 'revision', revision
  ) order by entity, entity_id), '[]'::jsonb)
  from avalto.records where owner_id = p_owner and not deleted;
$$;

-- Typed projections for reporting from the canonical app records.
create or replace view avalto.wallets as
select owner_id, entity_id as id, data->>'name' as name, data->>'type' as type,
       data->>'currency' as currency, (data->>'openingBalance')::numeric as opening_balance
from avalto.records where entity = 'wallet' and not deleted;

create or replace view avalto.transactions as
select owner_id, entity_id as id, data->>'title' as title, data->>'kind' as kind,
       (data->>'amount')::numeric as amount, data->>'currency' as currency,
       (data->>'date')::timestamptz as occurred_at, data->>'category' as category,
       data->>'wallet' as wallet_name
from avalto.records where entity = 'transaction' and not deleted;

create or replace view avalto.budgets as
select owner_id, entity_id as id, data->>'category' as category,
       (data->>'limit')::numeric as monthly_limit, data->>'currency' as currency
from avalto.records where entity = 'budget' and not deleted;

create or replace view avalto.recurring_payments as
select owner_id, entity_id as id, data->>'title' as title, data->>'category' as category,
       (data->>'amount')::numeric as amount, data->>'currency' as currency,
       (data->>'dueDay')::integer as due_day, data->>'frequency' as frequency,
       (data->>'active')::boolean as active
from avalto.records where entity = 'recurring' and not deleted;

create or replace view avalto.salary_distributions as
select owner_id, entity_id as id, data->>'transactionId' as transaction_id,
       (data->>'income')::numeric as income, data->>'currency' as currency,
       (data->>'date')::timestamptz as occurred_at, data->'allocations' as allocations
from avalto.records
where entity = 'salary-distribution' and entity_id <> 'salary-plan' and not deleted;

create or replace view avalto.salary_plans as
select owner_id, (data->>'income')::numeric as income, data->>'currency' as currency,
       data->'allocations' as allocations
from avalto.records
where entity = 'salary-distribution' and entity_id = 'salary-plan' and not deleted;
