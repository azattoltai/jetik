-- Jetik: жаттығу режимі, XP/деңгей/streak/белгілер, әлем картасы ойыны
-- 0001–0003-тен кейін SQL Editor-де бір рет орындаңыз.

create or replace function public.max_points(p_kind text)
returns int language sql immutable as $$
  select case when p_kind in ('single','context') then 1 else 2 end;
$$;

-- ============ КЕСТЕЛЕР ============
create table if not exists public.practice_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  subject      text not null check (subject in ('math','geo')),
  topic        text,
  question_ids bigint[] not null,
  answers      jsonb not null default '{}',   -- {"<question_id>": {"given": ..., "points": n}}
  earned       int not null default 0,
  max_total    int not null default 0,
  finished_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists practice_user_idx on public.practice_sessions (user_id, created_at desc);

create table if not exists public.xp_events (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  amount      int not null,
  source      text not null check (source in ('exam','practice','map')),
  created_at  timestamptz not null default now()
);
create index if not exists xp_user_idx on public.xp_events (user_id, created_at);

create table if not exists public.map_scores (
  id         bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  mode       int not null check (mode in (1,2,5)),
  score      int not null check (score >= 0),
  played_at  timestamptz not null default now()
);
create index if not exists map_week_idx on public.map_scores (played_at);

alter table public.practice_sessions enable row level security;
alter table public.xp_events         enable row level security;
alter table public.map_scores        enable row level security;

drop policy if exists "practice read own" on public.practice_sessions;
create policy "practice read own" on public.practice_sessions for select to authenticated using (user_id = auth.uid());
drop policy if exists "xp read own" on public.xp_events;
create policy "xp read own" on public.xp_events for select to authenticated using (user_id = auth.uid());
drop policy if exists "map read own" on public.map_scores;
create policy "map read own" on public.map_scores for select to authenticated using (user_id = auth.uid());

-- ============ ТЕСТ: XP қосылған нұсқа ============
create or replace function public.submit_attempt(p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a attempts%rowtype; v_math int; v_geo int; v_first boolean;
begin
  select * into a from attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'Әрекет табылмады'; end if;
  if a.finished_at is not null then
    return jsonb_build_object('math', a.score_math, 'geo', a.score_geo, 'total', a.total);
  end if;

  select coalesce(sum(public.score_question(q.kind, q.answer, a.answers->vq.subject->(vq.position::text))) filter (where vq.subject = 'math'), 0),
         coalesce(sum(public.score_question(q.kind, q.answer, a.answers->vq.subject->(vq.position::text))) filter (where vq.subject = 'geo'), 0)
    into v_math, v_geo
  from variant_questions vq join questions q on q.id = vq.question_id
  where vq.variant_id = a.variant_id;

  v_first := not exists (select 1 from attempts where user_id = a.user_id and variant_id = a.variant_id and finished_at is not null);

  update attempts set finished_at = least(now(), deadline + interval '1 minute'),
         score_math = v_math, score_geo = v_geo, total = v_math + v_geo, is_first = v_first
  where id = p_attempt;

  -- XP: бірінші әрекет — толық балл, қайта тапсыру — ширегі
  insert into xp_events (user_id, amount, source)
  values (a.user_id, case when v_first then v_math + v_geo else (v_math + v_geo) / 4 end, 'exam');

  return jsonb_build_object('math', v_math, 'geo', v_geo, 'total', v_math + v_geo, 'is_first', v_first);
end $$;

-- ============ ТАҚЫРЫПТАР СТАТИСТИКАСЫ ============
create or replace function public.topic_stats()
returns table (subject text, topic text, earned bigint, max_total bigint, pct int, seen bigint)
language sql stable security definer set search_path = public as $$
  with rows as (
    select q.subject, q.topic,
           public.score_question(q.kind, q.answer, a.answers->vq.subject->(vq.position::text)) as e,
           public.max_points(q.kind) as m
    from attempts a
    join variant_questions vq on vq.variant_id = a.variant_id
    join questions q on q.id = vq.question_id
    where a.user_id = auth.uid() and a.finished_at is not null
    union all
    select q.subject, q.topic, (x.value->>'points')::int, public.max_points(q.kind)
    from practice_sessions p
    cross join lateral jsonb_each(p.answers) x
    join questions q on q.id = x.key::bigint
    where p.user_id = auth.uid()
  ),
  topics as (
    select distinct q.subject, q.topic from questions q
    where q.active and q.topic is not null and q.kind <> 'context'
  )
  select t.subject, t.topic,
         coalesce(sum(r.e), 0)::bigint, coalesce(sum(r.m), 0)::bigint,
         case when coalesce(sum(r.m), 0) = 0 then null else round(100.0 * sum(r.e) / sum(r.m))::int end,
         count(r.m)::bigint
  from topics t left join rows r on r.subject = t.subject and r.topic = t.topic
  group by t.subject, t.topic
  order by t.subject, t.topic;
$$;

-- ============ ЖАТТЫҒУ ============
create or replace function public.start_practice(p_subject text, p_topic text default null, p_n int default 10)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_ids bigint[]; v_id uuid; v_max int;
begin
  if auth.uid() is null then raise exception 'Кіру қажет'; end if;
  select array_agg(id), sum(public.max_points(kind)) into v_ids, v_max from (
    select id, kind from questions
    where active and subject = p_subject and kind <> 'context'
      and (p_topic is null or topic = p_topic)
    order by random() limit least(greatest(p_n, 1), 20)
  ) t;
  if v_ids is null then raise exception 'Бұл тақырыпта сұрақ жоқ'; end if;
  insert into practice_sessions (user_id, subject, topic, question_ids, max_total)
  values (auth.uid(), p_subject, p_topic, v_ids, v_max) returning id into v_id;
  return v_id;
end $$;

create or replace function public.get_practice(p_session uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s practice_sessions%rowtype;
begin
  select * into s from practice_sessions where id = p_session and user_id = auth.uid();
  if not found then raise exception 'Жаттығу табылмады'; end if;
  return jsonb_build_object(
    'session', jsonb_build_object('id', s.id, 'subject', s.subject, 'topic', s.topic,
      'earned', s.earned, 'max_total', s.max_total, 'finished_at', s.finished_at),
    'questions', (
      select jsonb_agg(
        jsonb_build_object('id', q.id, 'kind', q.kind, 'difficulty', q.difficulty, 'topic', q.topic,
          'body', q.body, 'options', q.options, 'rows', q.rows)
        || case when s.answers ? q.id::text then jsonb_build_object(
             'given', s.answers->q.id::text->'given', 'points', (s.answers->q.id::text->>'points')::int,
             'answer', q.answer, 'explanation', q.explanation)
           else '{}'::jsonb end
        order by array_position(s.question_ids, q.id))
      from questions q where q.id = any(s.question_ids)));
end $$;

create or replace function public.answer_practice(p_session uuid, p_question bigint, p_given jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s practice_sessions%rowtype; q questions%rowtype; v_pts int; v_done boolean;
begin
  select * into s from practice_sessions where id = p_session and user_id = auth.uid() for update;
  if not found then raise exception 'Жаттығу табылмады'; end if;
  if not (p_question = any(s.question_ids)) then raise exception 'Сұрақ бұл жаттығуда жоқ'; end if;
  select * into q from questions where id = p_question;

  if s.answers ? p_question::text then
    v_pts := (s.answers->p_question::text->>'points')::int;
  else
    v_pts := public.score_question(q.kind, q.answer, p_given);
    update practice_sessions
       set answers = answers || jsonb_build_object(p_question::text, jsonb_build_object('given', p_given, 'points', v_pts)),
           earned = earned + v_pts
     where id = p_session
     returning * into s;
    v_done := (select count(*) from jsonb_object_keys(s.answers)) >= array_length(s.question_ids, 1);
    if v_done and s.finished_at is null then
      update practice_sessions set finished_at = now() where id = p_session;
      -- XP: әр дұрыс балл үшін 2 XP
      insert into xp_events (user_id, amount, source) values (s.user_id, s.earned * 2, 'practice');
    end if;
  end if;
  return jsonb_build_object('points', v_pts, 'max', public.max_points(q.kind),
                            'answer', q.answer, 'explanation', q.explanation);
end $$;

-- ============ КАРТА ОЙЫНЫ ============
create or replace function public.submit_map(p_mode int, p_score int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_best int;
begin
  if auth.uid() is null then raise exception 'Кіру қажет'; end if;
  if p_mode not in (1,2,5) then raise exception 'Режим қате'; end if;
  -- шамадан тыс нәтижені қабылдамау (минутына 45 елден артық емес, барлығы 200-ден аспайды)
  if p_score < 0 or p_score > least(200, p_mode * 45) then raise exception 'Нәтиже қате'; end if;
  insert into map_scores (user_id, mode, score) values (auth.uid(), p_mode, p_score);
  insert into xp_events (user_id, amount, source) values (auth.uid(), p_score, 'map');
  select max(score) into v_best from map_scores where user_id = auth.uid() and mode = p_mode;
  return jsonb_build_object('best', v_best, 'xp', p_score);
end $$;

create or replace function public.map_top(p_mode int, p_limit int default 10)
returns table (rank bigint, user_id uuid, first_name text, last_name text, avatar_url text, best int)
language sql stable security definer set search_path = public as $$
  with w as (select * from public.week_bounds(0)),
  b as (
    select m.user_id, max(m.score) best, min(m.played_at) filter (where true) first_at
    from map_scores m, w
    where m.mode = p_mode and m.played_at >= w.starts_at and m.played_at < w.ends_at
    group by m.user_id
  )
  select row_number() over (order by b.best desc, b.first_at), b.user_id, p.first_name, p.last_name, p.avatar_url, b.best
  from b join profiles p on p.id = b.user_id
  order by 1 limit p_limit;
$$;

-- ============ РЕЙТИНГ: тест + карта ============
-- Ұпай = әр нұсқаның бірінші әрекетінің балы + күніне ең жақсы карта нәтижесі
create or replace function public._points(p_from timestamptz, p_to timestamptz)
returns table (user_id uuid, pts int, tests int, at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.user_id, a.total, 1, a.finished_at from attempts a
  where a.is_first and a.finished_at >= p_from and a.finished_at < p_to
  union all
  select m.user_id, max(m.score), 0, max(m.played_at) from map_scores m
  where m.played_at >= p_from and m.played_at < p_to
  group by m.user_id, (m.played_at at time zone 'Asia/Almaty')::date;
$$;

create or replace function public.weekly_leaderboard(p_offset int default 0, p_limit int default 50)
returns table (rank bigint, user_id uuid, first_name text, last_name text, avatar_url text, points bigint, tests bigint)
language sql stable security definer set search_path = public as $$
  with w as (select * from public.week_bounds(p_offset)),
  s as (
    select x.user_id, sum(x.pts)::bigint points, sum(x.tests)::bigint tests, max(x.at) last_at
    from w, public._points(w.starts_at, w.ends_at) x
    group by x.user_id
  )
  select row_number() over (order by s.points desc, s.last_at asc), s.user_id, p.first_name, p.last_name, p.avatar_url, s.points, s.tests
  from s join profiles p on p.id = s.user_id
  order by 1 limit p_limit;
$$;

create or replace function public.my_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total_points', coalesce((select sum(pts) from public._points('-infinity', 'infinity') where user_id = auth.uid()), 0),
    'tests',        (select count(*) from attempts where user_id = auth.uid() and finished_at is not null),
    'best',         coalesce((select max(total) from attempts where user_id = auth.uid() and finished_at is not null), 0),
    'week_points',  coalesce((select l.points from public.weekly_leaderboard(0, 100000) l where l.user_id = auth.uid()), 0),
    'week_rank',    (select l.rank from public.weekly_leaderboard(0, 100000) l where l.user_id = auth.uid())
  );
$$;

-- ============ XP, ДЕҢГЕЙ, STREAK, БЕЛГІЛЕР ============
-- n-деңгейге жету үшін 50·n·(n−1) XP керек: 2-деңгей 100, 3-деңгей 300, 4-деңгей 600 ...
create or replace function public.my_game()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  v_xp int; v_level int; v_cur int; v_best int; v_today date := (now() at time zone 'Asia/Almaty')::date;
  v_badges text[] := '{}';
  v_tests int; v_max int; v_sub int; v_practice int; v_map int; v_top3 boolean;
begin
  select coalesce(sum(amount), 0) into v_xp from xp_events where user_id = uid;
  v_level := floor((1 + sqrt(1 + 4.0 * v_xp / 50)) / 2)::int;

  with d as (select distinct (created_at at time zone 'Asia/Almaty')::date as day from xp_events where user_id = uid),
  g as (select day, day - (row_number() over (order by day))::int as grp from d),
  isl as (select max(day) as e, count(*)::int as len from g group by grp)
  select coalesce(max(len), 0),
         coalesce((select len from isl where e >= v_today - 1 order by e desc limit 1), 0)
    into v_best, v_cur from isl;

  select count(*), coalesce(max(total), 0), coalesce(max(greatest(score_math, score_geo)), 0)
    into v_tests, v_max, v_sub from attempts where user_id = uid and finished_at is not null;
  select count(*) into v_practice from practice_sessions where user_id = uid and finished_at is not null;
  select coalesce(max(score), 0) into v_map from map_scores where user_id = uid;
  select exists (select 1 from weekly_winners where user_id = uid) into v_top3;

  if v_tests >= 1 then v_badges := v_badges || 'first_test'::text; end if;
  if v_tests >= 10 then v_badges := v_badges || 'tests_10'::text; end if;
  if v_max >= 80 then v_badges := v_badges || 'score_80'::text; end if;
  if v_sub >= 50 then v_badges := v_badges || 'subject_50'::text; end if;
  if v_best >= 3 then v_badges := v_badges || 'streak_3'::text; end if;
  if v_best >= 7 then v_badges := v_badges || 'streak_7'::text; end if;
  if v_practice >= 10 then v_badges := v_badges || 'practice_10'::text; end if;
  if v_map >= 30 then v_badges := v_badges || 'map_30'::text; end if;
  if v_level >= 5 then v_badges := v_badges || 'level_5'::text; end if;
  if v_top3 then v_badges := v_badges || 'top3'::text; end if;

  return jsonb_build_object(
    'xp', v_xp, 'level', v_level,
    'level_start', 50 * v_level * (v_level - 1),
    'level_next', 50 * (v_level + 1) * v_level,
    'streak', v_cur, 'best_streak', v_best,
    'active_today', exists (select 1 from xp_events where user_id = uid and (created_at at time zone 'Asia/Almaty')::date = v_today),
    'badges', to_jsonb(v_badges),
    'map_best', jsonb_build_object(
      '1', (select max(score) from map_scores where user_id = uid and mode = 1),
      '2', (select max(score) from map_scores where user_id = uid and mode = 2),
      '5', (select max(score) from map_scores where user_id = uid and mode = 5)));
end $$;

-- ============ ҚҰҚЫҚТАР ============
revoke execute on function public._points(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.topic_stats() from public, anon;
revoke execute on function public.start_practice(text, text, int) from public, anon;
revoke execute on function public.get_practice(uuid) from public, anon;
revoke execute on function public.answer_practice(uuid, bigint, jsonb) from public, anon;
revoke execute on function public.submit_map(int, int) from public, anon;
revoke execute on function public.map_top(int, int) from public, anon;
revoke execute on function public.my_game() from public, anon;
grant execute on function public.topic_stats() to authenticated;
grant execute on function public.start_practice(text, text, int) to authenticated;
grant execute on function public.get_practice(uuid) to authenticated;
grant execute on function public.answer_practice(uuid, bigint, jsonb) to authenticated;
grant execute on function public.submit_map(int, int) to authenticated;
grant execute on function public.map_top(int, int) to authenticated;
grant execute on function public.my_game() to authenticated;
grant execute on function public.weekly_leaderboard(int, int) to authenticated;
grant execute on function public.my_stats() to authenticated;
