begin;
create schema if not exists nexus_private;
revoke all on schema nexus_private from public, anon, authenticated;
grant usage on schema nexus_private to authenticated, service_role;

create table public.nexus_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null unique check (email = lower(trim(email))),
 role text not null default 'member' check(role in ('admin','member')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.nexus_members enable row level security;
revoke all on public.nexus_members from public, anon, authenticated;
grant select on public.nexus_members to authenticated;
grant all on public.nexus_members to service_role;
create policy nexus_members_read_self on public.nexus_members for select to authenticated using(user_id=(select auth.uid()));

create function nexus_private.has_access() returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.nexus_members where user_id=(select auth.uid()) and active)
$$;
revoke all on function nexus_private.has_access() from public, anon;
grant execute on function nexus_private.has_access() to authenticated, service_role;

create table public.nexus_documents (
 document_key text primary key,
 title text not null,
 source_sha text not null,
 admin_only boolean not null default false,
 active boolean not null default true,
 updated_at timestamptz not null default now()
);
create table public.nexus_document_chunks (
 document_key text not null references public.nexus_documents(document_key) on delete cascade,
 part integer not null check(part>=0),
 content text not null,
 primary key(document_key,part)
);
create table public.nexus_access_audit (
 id bigint generated always as identity primary key,
 actor_id uuid,
 action text not null,
 target_id uuid,
 detail jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.nexus_documents enable row level security;
alter table public.nexus_document_chunks enable row level security;
alter table public.nexus_access_audit enable row level security;
revoke all on public.nexus_documents,public.nexus_document_chunks,public.nexus_access_audit from public,anon,authenticated;
grant all on public.nexus_documents,public.nexus_document_chunks,public.nexus_access_audit to service_role;
grant usage,select on sequence public.nexus_access_audit_id_seq to service_role;
insert into public.nexus_members(user_id,email,role)
 select id,lower(email),'admin' from auth.users where id='cee24760-5264-4483-9b50-c7de683ac7a7' and lower(email)='dmonroy@tata.com.gt';
do $$begin if not exists(select 1 from public.nexus_members where role='admin') then raise exception 'Verified administrator not found'; end if;end$$;
commit;

alter table public.nexus_documents add column compressed_payload text, add column content_hash text;
