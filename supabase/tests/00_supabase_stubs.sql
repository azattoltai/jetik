-- Тесттер үшін Supabase-тің ең қажетті бөліктерін жай Postgres-те қайталау:
-- auth схемасы, auth.uid(), anon/authenticated рөлдері және storage кестелері.
-- Бұл файлды нақты Supabase жобасында орындамаңыз.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;

create extension if not exists pgcrypto;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}',
  raw_app_meta_data jsonb not null default '{}',
  last_sign_in_at timestamptz
);
-- Тестте ағымдағы пайдаланушы: set test.uid = '<uuid>';
-- PostgREST арқылы келгенде (жергілікті тексеру) JWT-дегі sub қолданылады, Supabase-тегідей.
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('test.uid', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::json->>'sub'
  )::uuid
$$;
-- auth.jwt(): JWT мазмұны (Supabase-тегідей). Тестте: set test.jwt = '{"amr":[{"method":"password"}]}';
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('test.jwt', true), '')::jsonb,
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb)
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
  select string_to_array(name, '/')
$$;

-- Supabase-тегідей: кестелерге рұқсат бар, ал шектеуді RLS жасайды
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
