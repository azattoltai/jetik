-- ============ ДОСТАР ЖӘНЕ НҰСҚАНЫ БІРГЕ ТАЛДАУ ============
-- Достар жеке кодпен қосылады (аты бойынша іздеу жоқ — оқушылардың құпиялылығы үшін).
-- Талдау бөлмесі: бір нұсқаны тапсырған достар бір-бірінің жауабын көріп, әр тапсырма бойынша
-- чатта сөйлеседі. Хабарламалар Supabase Realtime арқылы бірден келеді.

-- ---------- Дос коды ----------
alter table public.profiles add column if not exists friend_code text unique;

create or replace function public._new_friend_code()
returns text language plpgsql volatile as $$
declare v text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '') into v from generate_series(1, 6);
    exit when not exists (select 1 from public.profiles where friend_code = v);
  end loop;
  return v;
end $$;

create or replace function public.set_friend_code()
returns trigger language plpgsql as $$
begin
  if new.friend_code is null then new.friend_code := public._new_friend_code(); end if;
  return new;
end $$;

drop trigger if exists profiles_friend_code on public.profiles;
create trigger profiles_friend_code before insert on public.profiles
  for each row execute function public.set_friend_code();

update public.profiles set friend_code = public._new_friend_code() where friend_code is null;
alter table public.profiles alter column friend_code set not null;

-- ---------- Достық ----------
create table if not exists public.friendships (
  requester  uuid not null references auth.users(id) on delete cascade,
  addressee  uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create index if not exists friendships_addressee_idx on public.friendships (addressee);

alter table public.friendships enable row level security;
drop policy if exists "friendships read own" on public.friendships;
create policy "friendships read own" on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));

-- Достарым (қабылданған)
create or replace function public._friend_ids(p_user uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select case when requester = p_user then addressee else requester end
  from friendships where status = 'accepted' and p_user in (requester, addressee);
$$;

create or replace function public.add_friend(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare v_other uuid; v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Кіру қажет'; end if;
  select id into v_other from profiles where friend_code = upper(trim(p_code));
  if v_other is null then raise exception 'Мұндай код табылмады'; end if;
  if v_other = v_me then raise exception 'Бұл — сіздің өз кодыңыз'; end if;
  if exists (select 1 from friendships where requester = v_me and addressee = v_other) then
    return (select status from friendships where requester = v_me and addressee = v_other);
  end if;
  -- ол бізге бұрын сұраныс жіберген болса — бірден достасамыз
  if exists (select 1 from friendships where requester = v_other and addressee = v_me) then
    update friendships set status = 'accepted' where requester = v_other and addressee = v_me;
    return 'accepted';
  end if;
  -- спамнан қорғау: тәулігіне 30 сұраныстан артық емес
  if (select count(*) from friendships where requester = v_me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Бүгін тым көп сұраныс жібердіңіз';
  end if;
  insert into friendships (requester, addressee) values (v_me, v_other);
  return 'pending';
end $$;

create or replace function public.respond_friend(p_user uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_accept then
    update friendships set status = 'accepted' where requester = p_user and addressee = auth.uid() and status = 'pending';
  else
    delete from friendships where requester = p_user and addressee = auth.uid() and status = 'pending';
  end if;
  if not found then raise exception 'Сұраныс табылмады'; end if;
end $$;

-- Достан бас тарту немесе жіберілген сұранысты қайтарып алу
create or replace function public.remove_friend(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from friendships
  where (requester = auth.uid() and addressee = p_user) or (requester = p_user and addressee = auth.uid());
end $$;

-- Барлық байланыстар: достар, келген және жіберілген сұраныстар
create or replace function public.my_friends()
returns table (user_id uuid, first_name text, last_name text, avatar_url text, status text,
               xp bigint, week_points bigint, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  with f as (
    select case when requester = auth.uid() then addressee else requester end as uid,
           case when status = 'accepted' then 'friend'
                when requester = auth.uid() then 'outgoing' else 'incoming' end as st
    from friendships where auth.uid() in (requester, addressee)
  ), w as (select * from public.week_bounds(0))
  select p.id, p.first_name, p.last_name, p.avatar_url, f.st,
         case when f.st = 'friend' then (select coalesce(sum(amount), 0) from xp_events x where x.user_id = p.id)::bigint end,
         case when f.st = 'friend' then (select coalesce(sum(pt.pts), 0) from w, public._points(w.starts_at, w.ends_at) pt where pt.user_id = p.id)::bigint end,
         case when f.st = 'friend' then (select max(created_at) from xp_events x where x.user_id = p.id) end
  from f join profiles p on p.id = f.uid
  order by f.st, p.first_name;
$$;

-- Достар арасындағы апталық рейтинг (мен де кіремін)
create or replace function public.friends_leaderboard(p_offset int default 0)
returns table (rank bigint, user_id uuid, first_name text, last_name text, avatar_url text, points bigint, tests bigint)
language sql stable security definer set search_path = public as $$
  with w as (select * from public.week_bounds(p_offset)),
  ids as (select auth.uid() as id union select public._friend_ids(auth.uid())),
  s as (
    select ids.id, coalesce(sum(x.pts), 0)::bigint points, coalesce(sum(x.tests), 0)::bigint tests, max(x.at) last_at
    from ids cross join w left join lateral public._points(w.starts_at, w.ends_at) x on x.user_id = ids.id
    group by ids.id
  )
  select row_number() over (order by s.points desc, s.last_at asc nulls last), s.id, p.first_name, p.last_name, p.avatar_url, s.points, s.tests
  from s join profiles p on p.id = s.id
  order by 1;
$$;

-- ---------- Талдау бөлмелері ----------
create table if not exists public.review_rooms (
  id         uuid primary key default gen_random_uuid(),
  variant_id bigint not null references public.variants(id) on delete cascade,
  owner      uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.review_members (
  room_id  uuid not null references public.review_rooms(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists review_members_user_idx on public.review_members (user_id);
create table if not exists public.review_messages (
  id         bigserial primary key,
  room_id    uuid not null references public.review_rooms(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  subject    text check (subject in ('math','geo')),
  position   int check (position between 1 and 40),
  body       text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists review_messages_room_idx on public.review_messages (room_id, id);

alter table public.review_rooms    enable row level security;
alter table public.review_members  enable row level security;
alter table public.review_messages enable row level security;

create or replace function public.is_review_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from review_members where room_id = p_room and user_id = auth.uid());
$$;

drop policy if exists "rooms read members" on public.review_rooms;
create policy "rooms read members" on public.review_rooms for select to authenticated using (public.is_review_member(id));
drop policy if exists "room members read" on public.review_members;
create policy "room members read" on public.review_members for select to authenticated using (public.is_review_member(room_id));
drop policy if exists "messages read members" on public.review_messages;
create policy "messages read members" on public.review_messages for select to authenticated using (public.is_review_member(room_id));
drop policy if exists "messages insert members" on public.review_messages;
create policy "messages insert members" on public.review_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_review_member(room_id));
drop policy if exists "messages delete own" on public.review_messages;
create policy "messages delete own" on public.review_messages for delete to authenticated using (user_id = auth.uid());

-- Бөлме ашу: тек нұсқаны тапсырып болған адам ашады, тек достарын шақырады
create or replace function public.create_review(p_variant bigint, p_friends uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare v_room uuid; v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Кіру қажет'; end if;
  if not exists (select 1 from attempts where user_id = v_me and variant_id = p_variant and finished_at is not null) then
    raise exception 'Алдымен осы нұсқаны тапсырыңыз';
  end if;
  if coalesce(array_length(p_friends, 1), 0) = 0 then raise exception 'Кемінде бір досыңызды таңдаңыз'; end if;
  if coalesce(array_length(p_friends, 1), 0) > 10 then raise exception 'Бір бөлмеге 10 достан артық шақыруға болмайды'; end if;
  if exists (select 1 from unnest(p_friends) f where f not in (select public._friend_ids(v_me))) then
    raise exception 'Тек достарыңызды шақыра аласыз';
  end if;
  insert into review_rooms (variant_id, owner) values (p_variant, v_me) returning id into v_room;
  insert into review_members (room_id, user_id)
  select v_room, u from (select v_me as u union select unnest(p_friends)) s;
  return v_room;
end $$;

-- Бөлмеге тағы дос қосу (кез келген мүше өз досын қоса алады)
create or replace function public.invite_to_review(p_room uuid, p_friend uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_review_member(p_room) then raise exception 'Бөлме табылмады'; end if;
  if p_friend not in (select public._friend_ids(auth.uid())) then raise exception 'Тек достарыңызды шақыра аласыз'; end if;
  if (select count(*) from review_members where room_id = p_room) >= 11 then raise exception 'Бөлме толы'; end if;
  insert into review_members (room_id, user_id) values (p_room, p_friend) on conflict do nothing;
end $$;

create or replace function public.leave_review(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from review_members where room_id = p_room and user_id = auth.uid();
  delete from review_rooms r where r.id = p_room and not exists (select 1 from review_members m where m.room_id = r.id);
end $$;

-- Бөлменің толық мазмұны. Дұрыс жауаптар тек нұсқаны тапсырып болған мүшеге көрсетіледі,
-- әйтпесе талдау бөлмесі арқылы жауаптарды алдын ала білуге болар еді.
create or replace function public.get_review(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r review_rooms%rowtype; v_done boolean; v_num int;
begin
  if not public.is_review_member(p_room) then raise exception 'Бөлме табылмады'; end if;
  select * into r from review_rooms where id = p_room;
  select number into v_num from variants where id = r.variant_id;
  v_done := exists (select 1 from attempts where user_id = auth.uid() and variant_id = r.variant_id and finished_at is not null);

  return jsonb_build_object(
    'room', jsonb_build_object('id', r.id, 'variant_id', r.variant_id, 'variant_number', v_num, 'owner', r.owner, 'created_at', r.created_at),
    'unlocked', v_done,
    -- мүшелер және олардың бірінші аяқталған әрекеті
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'avatar_url', p.avatar_url,
        'total', a.total, 'score_math', a.score_math, 'score_geo', a.score_geo,
        'answers', case when v_done then a.answers end) order by a.total desc nulls last, p.first_name), '[]')
      from review_members m join profiles p on p.id = m.user_id
      left join lateral (
        select * from attempts x where x.user_id = m.user_id and x.variant_id = r.variant_id and x.finished_at is not null
        order by x.is_first desc, x.finished_at limit 1) a on true
      where m.room_id = p_room),
    'contexts', case when v_done then coalesce((
      select jsonb_object_agg(c.id::text, jsonb_build_object('title', c.title, 'body', c.body))
      from contexts c where c.id in (
        select q.context_id from variant_questions vq join questions q on q.id = vq.question_id
        where vq.variant_id = r.variant_id and q.context_id is not null)), '{}') else '{}' end,
    'questions', case when v_done then (
      select jsonb_agg(jsonb_build_object(
        'subject', vq.subject, 'position', vq.position, 'kind', q.kind, 'difficulty', q.difficulty, 'topic', q.topic,
        'context_id', q.context_id, 'body', q.body, 'options', q.options, 'rows', q.rows,
        'answer', q.answer, 'explanation', q.explanation) order by vq.subject desc, vq.position)
      from variant_questions vq join questions q on q.id = vq.question_id where vq.variant_id = r.variant_id) else '[]' end
  );
end $$;

-- Менің бөлмелерім
create or replace function public.my_reviews()
returns table (id uuid, variant_number int, created_at timestamptz, members bigint, messages bigint, last_message_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, v.number, r.created_at,
         (select count(*) from review_members m2 where m2.room_id = r.id),
         (select count(*) from review_messages x where x.room_id = r.id),
         (select max(x.created_at) from review_messages x where x.room_id = r.id)
  from review_members m join review_rooms r on r.id = m.room_id join variants v on v.id = r.variant_id
  where m.user_id = auth.uid()
  order by coalesce((select max(x.created_at) from review_messages x where x.room_id = r.id), r.created_at) desc;
$$;

-- Realtime: жаңа хабарламалар бірден келуі үшін (Supabase-те supabase_realtime жарияланымы бар)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'review_messages') then
    alter publication supabase_realtime add table public.review_messages;
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'add_friend(text)', 'respond_friend(uuid,boolean)', 'remove_friend(uuid)', 'my_friends()', 'friends_leaderboard(int)',
    'create_review(bigint,uuid[])', 'invite_to_review(uuid,uuid)', 'leave_review(uuid)', 'get_review(uuid)', 'my_reviews()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public._friend_ids(uuid) from public, anon, authenticated;
revoke execute on function public._new_friend_code() from public, anon, authenticated;
