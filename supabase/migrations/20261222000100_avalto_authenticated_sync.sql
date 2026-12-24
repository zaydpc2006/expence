-- Authenticated wrappers for the existing sync functions. Each owner is derived
-- from Supabase Auth, so a client cannot read or write another user's records.
create or replace function public.avalto_apply_operation(p_operation jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return avalto.apply_operation(auth.uid(), p_operation);
end;
$$;

create or replace function public.avalto_get_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return avalto.get_snapshot(auth.uid());
end;
$$;

create or replace function public.avalto_import_snapshot(p_records jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return avalto.import_snapshot(auth.uid(), p_records);
end;
$$;

revoke all on function public.avalto_apply_operation(jsonb) from public, anon;
revoke all on function public.avalto_get_snapshot() from public, anon;
revoke all on function public.avalto_import_snapshot(jsonb) from public, anon;
grant execute on function public.avalto_apply_operation(jsonb) to authenticated;
grant execute on function public.avalto_get_snapshot() to authenticated;
grant execute on function public.avalto_import_snapshot(jsonb) to authenticated;
