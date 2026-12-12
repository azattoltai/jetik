-- ============ ӘКІМШІ КІРУІН ШЕКТЕУ ============
-- 1) Әкімші құқығы тек әкімші аккаунтына пароль арқылы кірген сессияда жұмыс істейді.
--    Google немесе поштаға келген код арқылы кірсе, әкімші панелі ашылмайды.
-- 2) Рөлді сайттан (API арқылы) ешкім өзгерте алмайды, тек Supabase SQL Editor-ден.
-- 3) Парольдерді Supabase Auth өзі bcrypt хэш күйінде сақтайды (auth.users.encrypted_password);
--    біз оларды ешқашан оқымаймыз және көрсетпейміз.

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
     and coalesce((auth.jwt() -> 'amr') @> '[{"method":"password"}]'::jsonb, false);
$$;

create or replace function public.protect_profile_role()
returns trigger language plpgsql as $$
begin
  -- Рөлді тек SQL Editor (auth.uid() бос) өзгерте алады
  if new.role is distinct from old.role and auth.uid() is not null then
    new.role := old.role;
  end if;
  return new;
end $$;

drop function if exists public.admin_set_role(uuid, text);

-- Пайдаланушылар тізімі: кіру тәсілі және соңғы кіру уақыты қосылды
drop function if exists public.admin_users(text, int, int);
create or replace function public.admin_users(p_search text default null, p_limit int default 50, p_offset int default 0)
returns table (id uuid, email text, first_name text, last_name text, avatar_url text, role text,
               created_at timestamptz, provider text, last_sign_in_at timestamptz,
               attempts bigint, best_total int, xp bigint, last_active timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return query
  with base as (
    select p.id, u.email::text email, p.first_name, p.last_name, p.avatar_url, p.role, p.created_at,
           coalesce(u.raw_app_meta_data->>'provider', 'email') provider, u.last_sign_in_at
    from profiles p join auth.users u on u.id = p.id
    where p_search is null or p_search = ''
       or coalesce(p.first_name,'') || ' ' || coalesce(p.last_name,'') || ' ' || coalesce(u.email,'') ilike '%' || p_search || '%'
  )
  select b.id, b.email, b.first_name, b.last_name, b.avatar_url, b.role, b.created_at, b.provider, b.last_sign_in_at,
         (select count(*) from attempts a where a.user_id = b.id and a.finished_at is not null),
         (select max(a.total) from attempts a where a.user_id = b.id),
         (select coalesce(sum(x.amount), 0) from xp_events x where x.user_id = b.id)::bigint,
         (select max(x.created_at) from xp_events x where x.user_id = b.id),
         count(*) over ()
  from base b
  order by b.created_at desc
  limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0);
end $$;
revoke execute on function public.admin_users(text,int,int) from public, anon;
grant execute on function public.admin_users(text,int,int) to authenticated;
