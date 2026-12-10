-- Jetik: серверлік логика (RPC)
-- Ұпай тек серверде есептеледі. Дұрыс жауаптар тест аяқталғанға дейін клиентке берілмейді.

-- ============ АПТА (Алматы уақыты, дүйсенбіден басталады) ============
create or replace function public.week_bounds(p_offset int default 0)
returns table (week_start date, starts_at timestamptz, ends_at timestamptz)
language sql stable as $$
  with w as (
    select (date_trunc('week', (now() at time zone 'Asia/Almaty')) + make_interval(weeks => p_offset))::timestamp as s
  )
  select s::date, s at time zone 'Asia/Almaty', (s + interval '7 days') at time zone 'Asia/Almaty' from w;
$$;

-- ============ ИМПОРТ ============
-- Формат: {"contexts":[{key,subject,title,body}], "questions":[{subject,kind,difficulty,topic,context,body,options,rows,answer,explanation}]}
-- question.context — контекстің key мәні (тек kind = 'context' үшін)
create or replace function public._import(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c jsonb; q jsonb; n_c int := 0; n_q int := 0; v_ctx bigint;
begin
  for c in select * from jsonb_array_elements(coalesce(p->'contexts','[]'::jsonb)) loop
    insert into contexts (key, subject, title, body)
    values (c->>'key', c->>'subject', c->'title', c->'body')
    on conflict (key) do update set subject = excluded.subject, title = excluded.title, body = excluded.body;
    n_c := n_c + 1;
  end loop;

  for q in select * from jsonb_array_elements(coalesce(p->'questions','[]'::jsonb)) loop
    v_ctx := null;
    if q->>'context' is not null then
      select id into v_ctx from contexts where key = q->>'context';
      if v_ctx is null then raise exception 'Контекст табылмады: %', q->>'context'; end if;
    end if;
    if q->>'kind' in ('single','context') and jsonb_array_length(q->'options') <> 4 then
      raise exception 'Бір жауапты сұрақта 4 нұсқа болуы керек: %', q->'body'->>'kk';
    end if;
    if q->>'kind' = 'multi' and jsonb_array_length(q->'options') <> 6 then
      raise exception 'Бірнеше жауапты сұрақта 6 нұсқа болуы керек: %', q->'body'->>'kk';
    end if;
    if q->>'kind' = 'match' and (jsonb_array_length(q->'rows') <> 2 or jsonb_array_length(q->'answer') <> 2) then
      raise exception 'Сәйкестендіру сұрағында 2 жол (A, B) болуы керек: %', q->'body'->>'kk';
    end if;
    insert into questions (subject, kind, difficulty, topic, context_id, body, options, rows, answer, explanation)
    values (q->>'subject', q->>'kind', q->>'difficulty', q->>'topic', v_ctx,
            q->'body', q->'options', q->'rows', q->'answer', q->'explanation');
    n_q := n_q + 1;
  end loop;
  return jsonb_build_object('contexts', n_c, 'questions', n_q);
end $$;

create or replace function public.admin_import(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Тек әкімшіге рұқсат'; end if;
  return public._import(p);
end $$;

-- ============ НҰСҚА ҚҰРАСТЫРУ ============
-- Сұрақтарды ең ұзақ қолданылмағандарынан бастап кездейсоқ таңдайды
create or replace function public._pick(p_subject text, p_kind text, p_diff text, p_n int, p_exclude bigint[])
returns bigint[] language sql volatile as $$
  select coalesce(array_agg(id), '{}') from (
    select id from public.questions
    where subject = p_subject and kind = p_kind and active
      and (p_diff is null or difficulty = p_diff)
      and not (id = any(coalesce(p_exclude, '{}')))
    order by last_used_at nulls first, random()
    limit greatest(p_n, 0)
  ) t;
$$;

create or replace function public._build_subject(p_variant bigint, p_subject text, p_level int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_a int; v_c int; v_b int;
  ids bigint[] := '{}'; part bigint[]; v_ctx bigint; pos int := 0; r record;
begin
  -- 1–25: бір жауапты. Нұсқа нөмірі өскен сайын қиын сұрақтардың үлесі артады.
  v_a := greatest(10, 15 - (p_level - 1));
  v_c := least(7, 3 + (p_level - 1) / 2);
  v_b := 25 - v_a - v_c;
  ids := ids || public._pick(p_subject, 'single', 'A', v_a, ids);
  ids := ids || public._pick(p_subject, 'single', 'B', v_b, ids);
  ids := ids || public._pick(p_subject, 'single', 'C', v_c, ids);
  if coalesce(array_length(ids,1),0) < 25 then
    ids := ids || public._pick(p_subject, 'single', null, 25 - coalesce(array_length(ids,1),0), ids);
  end if;
  if coalesce(array_length(ids,1),0) < 25 then
    raise exception '% пәнінде бір жауапты сұрақтар жеткіліксіз', p_subject;
  end if;
  for r in select q.id from questions q where q.id = any(ids)
           order by q.difficulty, random() loop
    pos := pos + 1;
    insert into variant_questions values (p_variant, p_subject, pos, r.id);
  end loop;

  -- 26–30: бір контекстке ортақ 5 сұрақ
  select c.id into v_ctx from contexts c
  where c.subject = p_subject
    and (select count(*) from questions q where q.context_id = c.id and q.active) >= 5
  order by (select max(q.last_used_at) from questions q where q.context_id = c.id) nulls first, random()
  limit 1;
  if v_ctx is null then raise exception '% пәнінде 5 сұрағы бар контекст жоқ', p_subject; end if;
  for r in select q.id from questions q where q.context_id = v_ctx and q.active
           order by q.last_used_at nulls first, random() limit 5 loop
    ids := ids || r.id;
  end loop;
  pos := 25;
  for r in select q.id from questions q where q.context_id = v_ctx and q.id = any(ids)
           order by q.difficulty, random() loop
    pos := pos + 1;
    insert into variant_questions values (p_variant, p_subject, pos, r.id);
  end loop;

  -- 31–35: сәйкестендіру, 36–40: бірнеше жауапты (жеңілден қиынға қарай)
  part := public._pick(p_subject, 'match', null, 5, ids);
  if coalesce(array_length(part,1),0) < 5 then raise exception '% пәнінде сәйкестендіру сұрақтары жеткіліксіз', p_subject; end if;
  ids := ids || part; pos := 30;
  for r in select q.id from questions q where q.id = any(part) order by q.difficulty, random() loop
    pos := pos + 1; insert into variant_questions values (p_variant, p_subject, pos, r.id);
  end loop;

  part := public._pick(p_subject, 'multi', null, 5, ids);
  if coalesce(array_length(part,1),0) < 5 then raise exception '% пәнінде бірнеше жауапты сұрақтар жеткіліксіз', p_subject; end if;
  ids := ids || part; pos := 35;
  for r in select q.id from questions q where q.id = any(part) order by q.difficulty, random() loop
    pos := pos + 1; insert into variant_questions values (p_variant, p_subject, pos, r.id);
  end loop;

  update questions set last_used_at = now() where id = any(ids);
end $$;

create or replace function public.generate_variant(p_publish_at timestamptz default now())
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_num int; v_level int;
begin
  select coalesce(max(number), 0) + 1 into v_num from variants;
  v_level := v_num;
  insert into variants (number, level, publish_at) values (v_num, v_level, p_publish_at) returning id into v_id;
  perform public._build_subject(v_id, 'math', v_level);
  perform public._build_subject(v_id, 'geo',  v_level);
  return v_id;
end $$;

create or replace function public.admin_generate_variant()
returns bigint language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Тек әкімшіге рұқсат'; end if;
  return public.generate_variant(now());
end $$;

-- ============ ТЕСТ ТАПСЫРУ ============
create or replace function public.start_attempt(p_variant bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Кіру қажет'; end if;
  if not exists (select 1 from variants where id = p_variant and publish_at <= now()) then
    raise exception 'Нұсқа әлі жарияланбаған';
  end if;
  -- аяқталмаған, уақыты бітпеген әрекет болса, соны жалғастырады
  select id into v_id from attempts
  where user_id = auth.uid() and variant_id = p_variant and finished_at is null and deadline > now()
  order by started_at desc limit 1;
  if v_id is not null then return v_id; end if;

  insert into attempts (user_id, variant_id, deadline)
  values (auth.uid(), p_variant, now() + interval '160 minutes')
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.save_answers(p_attempt uuid, p_answers jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  update attempts set answers = p_answers
  where id = p_attempt and user_id = auth.uid() and finished_at is null
    and now() <= deadline + interval '1 minute';
  if not found then raise exception 'Жауаптарды сақтау мүмкін емес (тест аяқталған немесе уақыт біткен)'; end if;
end $$;

-- Бір тапсырманың балы
create or replace function public.score_question(p_kind text, p_answer jsonb, p_given jsonb)
returns int language plpgsql immutable as $$
declare v_err int; v_sel int[]; v_cor int[];
begin
  if p_given is null or jsonb_typeof(p_given) = 'null' then return 0; end if;
  if p_kind in ('single','context') then
    if jsonb_typeof(p_given) <> 'number' then return 0; end if;
    return case when (p_given)::int = (p_answer)::int then 1 else 0 end;
  elsif p_kind = 'match' then
    if jsonb_typeof(p_given) <> 'array' then return 0; end if;
    return (case when p_given->0 = p_answer->0 then 1 else 0 end)
         + (case when p_given->1 = p_answer->1 then 1 else 0 end);
  else -- multi
    if jsonb_typeof(p_given) <> 'array' or jsonb_array_length(p_given) = 0 then return 0; end if;
    select array_agg(distinct x::int) into v_sel from jsonb_array_elements_text(p_given) x;
    select array_agg(distinct x::int) into v_cor from jsonb_array_elements_text(p_answer) x;
    select count(*) into v_err from (
      (select unnest(v_sel) except select unnest(v_cor))
      union all
      (select unnest(v_cor) except select unnest(v_sel))
    ) d;
    return case when v_err = 0 then 2 when v_err = 1 then 1 else 0 end;
  end if;
end $$;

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

  v_first := not exists (select 1 from attempts where user_id = a.user_id and variant_id = a.variant_id
                         and finished_at is not null);

  update attempts set finished_at = least(now(), deadline + interval '1 minute'),
         score_math = v_math, score_geo = v_geo, total = v_math + v_geo, is_first = v_first
  where id = p_attempt;

  return jsonb_build_object('math', v_math, 'geo', v_geo, 'total', v_math + v_geo, 'is_first', v_first);
end $$;

-- Тест беті үшін барлық дерек. Тест аяқталмаса — дұрыс жауаптарсыз.
create or replace function public.get_attempt(p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a attempts%rowtype; v_done boolean; v_num int; res jsonb;
begin
  select * into a from attempts where id = p_attempt and user_id = auth.uid();
  if not found then raise exception 'Әрекет табылмады'; end if;
  v_done := a.finished_at is not null;
  select number into v_num from variants where id = a.variant_id;

  select jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', a.id, 'variant_id', a.variant_id, 'variant_number', v_num,
      'started_at', a.started_at, 'deadline', a.deadline, 'finished_at', a.finished_at,
      'answers', a.answers, 'score_math', a.score_math, 'score_geo', a.score_geo,
      'total', a.total, 'is_first', a.is_first, 'now', now()),
    'contexts', coalesce((
      select jsonb_object_agg(c.id::text, jsonb_build_object('title', c.title, 'body', c.body))
      from contexts c where c.id in (
        select q.context_id from variant_questions vq join questions q on q.id = vq.question_id
        where vq.variant_id = a.variant_id and q.context_id is not null)
    ), '{}'::jsonb),
    'questions', (
      select jsonb_agg(
        jsonb_build_object(
          'subject', vq.subject, 'position', vq.position, 'kind', q.kind,
          'difficulty', q.difficulty, 'topic', q.topic, 'context_id', q.context_id,
          'body', q.body, 'options', q.options, 'rows', q.rows)
        || case when v_done then jsonb_build_object(
             'answer', q.answer, 'explanation', q.explanation,
             'points', public.score_question(q.kind, q.answer, a.answers->vq.subject->(vq.position::text)))
           else '{}'::jsonb end
        order by vq.subject desc, vq.position)
      from variant_questions vq join questions q on q.id = vq.question_id
      where vq.variant_id = a.variant_id)
  ) into res;
  return res;
end $$;

-- ============ РЕЙТИНГ ============
create or replace function public.weekly_leaderboard(p_offset int default 0, p_limit int default 50)
returns table (rank bigint, user_id uuid, first_name text, last_name text, avatar_url text, points bigint, tests bigint)
language sql stable security definer set search_path = public as $$
  with w as (select * from public.week_bounds(p_offset)),
  s as (
    select a.user_id, sum(a.total)::bigint as points, count(*)::bigint as tests, max(a.finished_at) as last_at
    from attempts a, w
    where a.is_first and a.finished_at >= w.starts_at and a.finished_at < w.ends_at
    group by a.user_id
  )
  select row_number() over (order by s.points desc, s.last_at asc) as rank,
         s.user_id, p.first_name, p.last_name, p.avatar_url, s.points, s.tests
  from s join profiles p on p.id = s.user_id
  order by rank
  limit p_limit;
$$;

create or replace function public.my_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total_points', coalesce((select sum(total) from attempts where user_id = auth.uid() and is_first), 0),
    'tests',        (select count(*) from attempts where user_id = auth.uid() and finished_at is not null),
    'best',         coalesce((select max(total) from attempts where user_id = auth.uid() and finished_at is not null), 0),
    'week_points',  coalesce((select l.points from public.weekly_leaderboard(0, 100000) l where l.user_id = auth.uid()), 0),
    'week_rank',    (select l.rank from public.weekly_leaderboard(0, 100000) l where l.user_id = auth.uid())
  );
$$;

-- Өткен аптаның үздік 3 қатысушысын тіркейді (cron әр дүйсенбі 00:05 Алматы уақытымен іске қосады)
create or replace function public.close_week()
returns void language plpgsql security definer set search_path = public as $$
declare v_start date;
begin
  select week_start into v_start from public.week_bounds(-1);
  insert into weekly_winners (week_start, rank, user_id, points)
  select v_start, l.rank, l.user_id, l.points from public.weekly_leaderboard(-1, 3) l
  on conflict (week_start, rank) do nothing;
end $$;

-- ============ ҚҰҚЫҚТАР ============
revoke execute on function public._import(jsonb) from public, anon, authenticated;
revoke execute on function public._pick(text,text,text,int,bigint[]) from public, anon, authenticated;
revoke execute on function public._build_subject(bigint,text,int) from public, anon, authenticated;
revoke execute on function public.generate_variant(timestamptz) from public, anon, authenticated;
revoke execute on function public.close_week() from public, anon, authenticated;
revoke execute on function public.weekly_leaderboard(int,int) from public, anon;
revoke execute on function public.start_attempt(bigint) from public, anon;
revoke execute on function public.save_answers(uuid,jsonb) from public, anon;
revoke execute on function public.submit_attempt(uuid) from public, anon;
revoke execute on function public.get_attempt(uuid) from public, anon;
revoke execute on function public.my_stats() from public, anon;
revoke execute on function public.admin_import(jsonb) from public, anon;
revoke execute on function public.admin_generate_variant() from public, anon;

grant execute on function public.weekly_leaderboard(int,int) to authenticated;
grant execute on function public.start_attempt(bigint) to authenticated;
grant execute on function public.save_answers(uuid,jsonb) to authenticated;
grant execute on function public.submit_attempt(uuid) to authenticated;
grant execute on function public.get_attempt(uuid) to authenticated;
grant execute on function public.my_stats() to authenticated;
grant execute on function public.admin_import(jsonb) to authenticated;
grant execute on function public.admin_generate_variant() to authenticated;
