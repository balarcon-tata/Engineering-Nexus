begin;
create or replace function nexus_private.is_admin() returns boolean language sql stable security invoker set search_path='' as $$select exists(select 1 from public.nexus_members where user_id=(select auth.uid()) and active and role='admin')$$;
revoke all on function nexus_private.is_admin() from public,anon;
grant execute on function nexus_private.is_admin() to authenticated,service_role;
do $do$
declare t text;
begin
 foreach t in array array['rutas_activas','plan_congelado','eficiencias_operacion','hc_actual_area','pegado','control_actualizaciones','parametros_generales','mod_area_semanal','proyecciones_congeladas','programa_pegado','corte_plano_historial','engineering_balance_registry','engineering_balance_config','engineering_balance_rows','engineering_balance_results'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy nexus_members_only on public.%I as restrictive for all to authenticated using ((select nexus_private.has_access())) with check ((select nexus_private.has_access()))',t);
  execute format('create policy nexus_authorized_read on public.%I for select to authenticated using ((select nexus_private.has_access()))',t);
 end loop;
 foreach t in array array['eficiencias_operacion','hc_actual_area','parametros_generales','mod_area_semanal','programa_pegado'] loop
  execute format('grant insert,update on public.%I to authenticated',t);
  execute format('create policy nexus_authorized_insert on public.%I for insert to authenticated with check ((select nexus_private.has_access()))',t);
  execute format('create policy nexus_authorized_update on public.%I for update to authenticated using ((select nexus_private.has_access())) with check ((select nexus_private.has_access()))',t);
 end loop;
 foreach t in array array['pegado','control_actualizaciones'] loop
  execute format('grant insert,update,delete on public.%I to authenticated',t);
  execute format('create policy nexus_admin_insert on public.%I as restrictive for insert to authenticated with check ((select nexus_private.is_admin()))',t);
  execute format('create policy nexus_admin_update on public.%I as restrictive for update to authenticated using ((select nexus_private.is_admin())) with check ((select nexus_private.is_admin()))',t);
  execute format('create policy nexus_admin_delete on public.%I as restrictive for delete to authenticated using ((select nexus_private.is_admin()))',t);
  execute format('create policy nexus_admin_write on public.%I for all to authenticated using ((select nexus_private.is_admin())) with check ((select nexus_private.is_admin()))',t);
 end loop;
end $do$;
-- Restrict existing history RPCs as well as direct table access.
do $do$
declare f record; definition text;
begin
 for f in select p.oid,pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('guardar_historial_corte_plano','versiones_corte_plano') loop
  definition:=replace(f.definition,'exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null and lower(split_part(email,''@'',2))=''tata.com.gt'')','exists(select 1 from public.nexus_members where user_id=auth.uid() and active)');
  if definition=f.definition then raise exception 'Unexpected history RPC definition';end if;
  execute definition;
  execute format('revoke all on function %s from public,anon',f.oid::regprocedure);
  execute format('grant execute on function %s to authenticated,service_role',f.oid::regprocedure);
 end loop;
end $do$;
commit;
