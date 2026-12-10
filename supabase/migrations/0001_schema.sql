-- Jetik: негізгі схема
-- Supabase SQL Editor-де ретімен орындаңыз: 0001 → 0002 → 0003 → seed.sql

create extension if not exists pgcrypto;

-- ============ PROFILES ============
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  first_name  text,
  last_name   text,
  avatar_url  text,
  locale      text not null default 'kk' check (locale in ('kk','ru')),
  role        text not null default 'student' check (role in ('student','admin')),
  created_at  timestamptz not null default now()
);

-- Жаңа пайдаланушы тіркелгенде профиль автоматты түрде құрылады.
-- Google арқылы кірсе, аты-жөні мен суреті Google профилінен алынады.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, first_name, last_name, avatar_url)
  values (
    new.id,
    nullif(coalesce(new.raw_user_meta_data->>'given_name', split_part(new.raw_user_meta_data->>'full_name',' ',1)), ''),
    nullif(coalesce(new.raw_user_meta_data->>'family_name', nullif(split_part(new.raw_user_meta_data->>'full_name',' ',2),'')), ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Пайдаланушы өз рөлін өзгерте алмауы үшін
create or replace function public.protect_profile_role()
returns trigger language plpgsql as $$
begin
  -- SQL Editor немесе service role арқылы (auth.uid() бос) өзгертуге рұқсат
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ============ CONTENT ============
create table if not exists public.contexts (
  id          bigserial primary key,
  key         text unique,
  subject     text not null check (subject in ('math','geo')),
  title       jsonb not null,           -- {"kk": "...", "ru": "..."}
  body        jsonb not null,           -- HTML мәтін, {"kk": "...", "ru": "..."}
  created_at  timestamptz not null default now()
);

create table if not exists public.questions (
  id           bigserial primary key,
  subject      text not null check (subject in ('math','geo')),
  kind         text not null check (kind in ('single','context','match','multi')),
  difficulty   text not null check (difficulty in ('A','B','C')),
  topic        text,
  context_id   bigint references public.contexts(id) on delete cascade,
  body         jsonb not null,          -- {"kk","ru"}
  options      jsonb not null,          -- [{"kk","ru"}, ...]
  rows         jsonb,                   -- match үшін: [{"kk","ru"}, {"kk","ru"}]
  answer       jsonb not null,          -- single/context: 0..3; multi: [i,...]; match: [a,b]
  explanation  jsonb,
  active       boolean not null default true,
  last_used_at timestamptz,
  created_at   timestamptz not null default now(),
  check (kind <> 'context' or context_id is not null)
);
create index if not exists questions_pick_idx on public.questions (subject, kind, difficulty, active);

-- ============ VARIANTS ============
create table if not exists public.variants (
  id          bigserial primary key,
  number      int not null unique,
  level       int not null default 1,
  combo       text not null default 'math-geo',
  publish_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create table if not exists public.variant_questions (
  variant_id  bigint not null references public.variants(id) on delete cascade,
  subject     text not null check (subject in ('math','geo')),
  position    int not null check (position between 1 and 40),
  question_id bigint not null references public.questions(id),
  primary key (variant_id, subject, position)
);

-- ============ ATTEMPTS ============
create table if not exists public.attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  variant_id   bigint not null references public.variants(id) on delete cascade,
  answers      jsonb not null default '{"math":{},"geo":{}}',
  started_at   timestamptz not null default now(),
  deadline     timestamptz not null,
  finished_at  timestamptz,
  score_math   int,
  score_geo    int,
  total        int,
  is_first     boolean not null default false   -- рейтингке тек алғашқы аяқталған әрекет кіреді
);
create index if not exists attempts_user_idx on public.attempts (user_id, variant_id);
create index if not exists attempts_week_idx on public.attempts (finished_at) where is_first;

create table if not exists public.weekly_winners (
  week_start  date not null,
  rank        int not null check (rank between 1 and 3),
  user_id     uuid not null references auth.users(id) on delete cascade,
  points      int not null,
  primary key (week_start, rank)
);

-- ============ RLS ============
alter table public.profiles          enable row level security;
alter table public.contexts          enable row level security;
alter table public.questions         enable row level security;
alter table public.variants          enable row level security;
alter table public.variant_questions enable row level security;
alter table public.attempts          enable row level security;
alter table public.weekly_winners    enable row level security;

-- Профильдер: аты мен аватары рейтингте көрінеді, өзгертуге тек өзіне рұқсат
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Сұрақтар мен жауаптарды тек әкімші тікелей оқиды.
-- Оқушыларға сұрақтар жауапсыз, тек RPC арқылы беріледі (0002).
drop policy if exists "questions admin" on public.questions;
create policy "questions admin" on public.questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "contexts admin" on public.contexts;
create policy "contexts admin" on public.contexts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "vq admin" on public.variant_questions;
create policy "vq admin" on public.variant_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "variants read published" on public.variants;
create policy "variants read published" on public.variants for select to authenticated
  using (publish_at <= now() or public.is_admin());
drop policy if exists "variants admin write" on public.variants;
create policy "variants admin write" on public.variants for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Әрекеттер: тек өзінікін оқиды. Жазу тек RPC арқылы (ұпайды бұрмалауға болмайды).
drop policy if exists "attempts read own" on public.attempts;
create policy "attempts read own" on public.attempts for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "winners read" on public.weekly_winners;
create policy "winners read" on public.weekly_winners for select to authenticated using (true);

-- ============ STORAGE: аватарлар ============
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatar read" on storage.objects;
create policy "avatar read" on storage.objects for select
  using (bucket_id = 'avatars');
drop policy if exists "avatar insert own" on storage.objects;
create policy "avatar insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatar update own" on storage.objects;
create policy "avatar update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatar delete own" on storage.objects;
create policy "avatar delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
