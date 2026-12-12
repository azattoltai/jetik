-- ============ ӘКІМШІ ПАНЕЛІ ============
-- Шолу, пайдаланушылар, нұсқалар статистикасы, сұрақтарды қосу/өңдеу/өшіру.
-- Барлық функция тек әкімшіге рұқсат етеді (is_admin()).

create or replace function public._require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Тек әкімшіге рұқсат'; end if;
end $$;

-- ---------- Шолу ----------
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare w record; v jsonb;
begin
  perform public._require_admin();
  select * into w from public.week_bounds(0);
  select jsonb_build_object(
    'users',            (select count(*) from profiles),
    'users_week',       (select count(*) from profiles where created_at >= w.starts_at),
    'active_week',      (select count(distinct user_id) from xp_events where created_at >= w.starts_at),
    'attempts_week',    (select count(*) from attempts where started_at >= w.starts_at),
    'finished_week',    (select count(*) from attempts where finished_at >= w.starts_at),
    'avg_total_week',   (select round(avg(total)) from attempts where finished_at >= w.starts_at and is_first),
    'practice_week',    (select count(*) from practice_sessions where created_at >= w.starts_at),
    'map_week',         (select count(*) from map_scores where played_at >= w.starts_at),
    'questions',        (select count(*) from questions),
    'questions_active', (select count(*) from questions where active),
    'variants',         (select count(*) from variants),
    'next_variant',     (select min(publish_at) from variants where publish_at > now()),
    -- әр пән бойынша белсенді сұрақтар саны
    'coverage', (
      select coalesce(jsonb_object_agg(s.subject, s.c), '{}') from (
        select subject, jsonb_build_object(
          'single',   count(*) filter (where kind = 'single'),
          'single_A', count(*) filter (where kind = 'single' and difficulty = 'A'),
          'single_B', count(*) filter (where kind = 'single' and difficulty = 'B'),
          'single_C', count(*) filter (where kind = 'single' and difficulty = 'C'),
          'context',  count(*) filter (where kind = 'context'),
          'contexts', (select count(*) from contexts c where c.subject = q.subject
                         and (select count(*) from questions x where x.context_id = c.id and x.active) >= 5),
          'match',    count(*) filter (where kind = 'match'),
          'multi',    count(*) filter (where kind = 'multi')
        ) c
        from questions q where active group by subject
      ) s)
  ) into v;
  return v;
end $$;

-- ---------- Пайдаланушылар ----------
create or replace function public.admin_users(p_search text default null, p_limit int default 50, p_offset int default 0)
returns table (id uuid, email text, first_name text, last_name text, avatar_url text, role text,
               created_at timestamptz, attempts bigint, best_total int, xp bigint, last_active timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return query
  with base as (
    select p.id, u.email::text email, p.first_name, p.last_name, p.avatar_url, p.role, p.created_at
    from profiles p join auth.users u on u.id = p.id
    where p_search is null or p_search = ''
       or coalesce(p.first_name,'') || ' ' || coalesce(p.last_name,'') || ' ' || coalesce(u.email,'') ilike '%' || p_search || '%'
  )
  select b.id, b.email, b.first_name, b.last_name, b.avatar_url, b.role, b.created_at,
         (select count(*) from attempts a where a.user_id = b.id and a.finished_at is not null),
         (select max(a.total) from attempts a where a.user_id = b.id),
         (select coalesce(sum(x.amount), 0) from xp_events x where x.user_id = b.id)::bigint,
         (select max(x.created_at) from xp_events x where x.user_id = b.id),
         count(*) over ()
  from base b
  order by b.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if p_role not in ('student','admin') then raise exception 'Рөл қате'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'Өзіңізді әкімшіліктен шығара алмайсыз'; end if;
  update profiles set role = p_role where id = p_user;
  if not found then raise exception 'Пайдаланушы табылмады'; end if;
end $$;

-- ---------- Нұсқалар ----------
create or replace function public.admin_variants()
returns table (id bigint, number int, level int, publish_at timestamptz, attempts bigint, finished bigint,
               avg_total int, avg_math int, avg_geo int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return query
  select v.id, v.number, v.level, v.publish_at,
         count(a.id), count(a.finished_at),
         round(avg(a.total) filter (where a.is_first))::int,
         round(avg(a.score_math) filter (where a.is_first))::int,
         round(avg(a.score_geo) filter (where a.is_first))::int
  from variants v left join attempts a on a.variant_id = v.id
  group by v.id
  order by v.number desc;
end $$;

-- Нұсқаның әр тапсырмасы: оқушылардың орташа нәтижесі (бірінші әрекеттер бойынша)
create or replace function public.admin_variant_questions(p_variant bigint)
returns table (subject text, "position" int, question_id bigint, kind text, difficulty text, topic text,
               body jsonb, active boolean, answered bigint, avg_pct int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return query
  select vq.subject, vq.position, q.id, q.kind, q.difficulty, q.topic, q.body, q.active,
         count(a.id),
         round(100.0 * avg(public.score_question(q.kind, q.answer, a.answers->vq.subject->(vq.position::text))) filter (where a.id is not null)
               / public.max_points(q.kind))::int
  from variant_questions vq
  join questions q on q.id = vq.question_id
  left join attempts a on a.variant_id = vq.variant_id and a.is_first and a.finished_at is not null
  where vq.variant_id = p_variant
  group by vq.subject, vq.position, q.id
  order by vq.subject desc, vq.position;
end $$;

-- Нұсқаны белгілі уақытқа жоспарлау (немесе қазір шығару)
create or replace function public.admin_schedule_variant(p_publish_at timestamptz default now())
returns bigint language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  return public.generate_variant(coalesce(p_publish_at, now()));
end $$;

create or replace function public.admin_set_variant_publish(p_variant bigint, p_publish_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if exists (select 1 from attempts where variant_id = p_variant) then
    raise exception 'Бұл нұсқаны тапсырғандар бар, уақытын өзгертуге болмайды';
  end if;
  update variants set publish_at = p_publish_at where id = p_variant;
end $$;

create or replace function public.admin_delete_variant(p_variant bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if exists (select 1 from attempts where variant_id = p_variant) then
    raise exception 'Бұл нұсқаны тапсырғандар бар, өшіруге болмайды';
  end if;
  delete from variants where id = p_variant;
end $$;

-- ---------- Сұрақтар ----------
-- Сұрақты тексеру (импортпен бірдей ереже + жауап форматы)
create or replace function public._validate_question(q jsonb)
returns void language plpgsql immutable as $$
declare k text := q->>'kind'; n int; a jsonb := q->'answer';
begin
  if q->>'subject' not in ('math','geo') then raise exception 'Пән қате'; end if;
  if k not in ('single','context','match','multi') then raise exception 'Сұрақ түрі қате'; end if;
  if q->>'difficulty' not in ('A','B','C') then raise exception 'Деңгей A, B немесе C болуы керек'; end if;
  if coalesce(trim(q->'body'->>'kk'), '') = '' or coalesce(trim(q->'body'->>'ru'), '') = '' then
    raise exception 'Сұрақ мәтіні екі тілде де толтырылуы керек';
  end if;
  if jsonb_typeof(q->'options') <> 'array' then raise exception 'Жауап нұсқалары жоқ'; end if;
  n := jsonb_array_length(q->'options');
  if exists (select 1 from jsonb_array_elements(q->'options') o
             where coalesce(trim(o->>'kk'), '') = '' or coalesce(trim(o->>'ru'), '') = '') then
    raise exception 'Барлық жауап нұсқалары екі тілде толтырылуы керек';
  end if;
  if k in ('single','context') then
    if n <> 4 then raise exception 'Бір жауапты сұрақта 4 нұсқа болуы керек'; end if;
    if jsonb_typeof(a) <> 'number' or (a)::int not between 0 and 3 then raise exception 'Дұрыс жауап 0–3 аралығындағы сан болуы керек'; end if;
  elsif k = 'multi' then
    if n <> 6 then raise exception 'Бірнеше жауапты сұрақта 6 нұсқа болуы керек'; end if;
    if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) = 0 then raise exception 'Кемінде бір дұрыс жауап белгілеңіз'; end if;
    if exists (select 1 from jsonb_array_elements(a) x where jsonb_typeof(x) <> 'number' or x::int not between 0 and 5) then
      raise exception 'Дұрыс жауаптар 0–5 аралығында болуы керек';
    end if;
  else -- match
    if n <> 4 then raise exception 'Сәйкестендіру сұрағында 4 нұсқа болуы керек'; end if;
    if jsonb_typeof(q->'rows') <> 'array' or jsonb_array_length(q->'rows') <> 2 then raise exception 'Сәйкестендіру сұрағында 2 жол (A, B) болуы керек'; end if;
    if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) <> 2
       or exists (select 1 from jsonb_array_elements(a) x where jsonb_typeof(x) <> 'number' or x::int not between 0 and 3) then
      raise exception 'Сәйкестендіру жауабы [A, B] түрінде, 0–3 аралығында болуы керек';
    end if;
  end if;
  if k = 'context' and q->>'context_id' is null then raise exception 'Контекстік сұраққа контекст таңдаңыз'; end if;
end $$;

-- id берілсе — жаңарту, берілмесе — жаңа сұрақ
create or replace function public.admin_save_question(p jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id','')::bigint; v_ctx bigint;
begin
  perform public._require_admin();
  perform public._validate_question(p);
  v_ctx := case when p->>'kind' = 'context' then (p->>'context_id')::bigint end;
  if v_ctx is not null and not exists (select 1 from contexts where id = v_ctx and subject = p->>'subject') then
    raise exception 'Контекст табылмады немесе басқа пәнге жатады';
  end if;
  if v_id is null then
    insert into questions (subject, kind, difficulty, topic, context_id, body, options, rows, answer, explanation, active)
    values (p->>'subject', p->>'kind', p->>'difficulty', nullif(trim(p->>'topic'),''), v_ctx, p->'body', p->'options',
            case when p->>'kind' = 'match' then p->'rows' end, p->'answer', p->'explanation', coalesce((p->>'active')::boolean, true))
    returning id into v_id;
  else
    update questions set subject = p->>'subject', kind = p->>'kind', difficulty = p->>'difficulty',
           topic = nullif(trim(p->>'topic'),''), context_id = v_ctx, body = p->'body', options = p->'options',
           rows = case when p->>'kind' = 'match' then p->'rows' end, answer = p->'answer', explanation = p->'explanation',
           active = coalesce((p->>'active')::boolean, active)
    where id = v_id;
    if not found then raise exception 'Сұрақ табылмады'; end if;
  end if;
  return v_id;
end $$;

-- Нұсқада қолданылған сұрақты өшіруге болмайды (тек белсенсіз етуге болады)
create or replace function public.admin_delete_question(p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if exists (select 1 from variant_questions where question_id = p_id) then
    update questions set active = false where id = p_id;
    return 'deactivated';
  end if;
  delete from questions where id = p_id;
  return 'deleted';
end $$;

-- Сұрақтың статистикасы: барлық нұсқалардағы бірінші әрекеттер бойынша
create or replace function public.admin_question_stats(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public._require_admin();
  select jsonb_build_object(
    'variants', count(distinct vq.variant_id),
    'answered', count(a.id),
    'avg_pct', round(100.0 * avg(public.score_question(q.kind, q.answer, a.answers->vq.subject->(vq.position::text))) filter (where a.id is not null)
                     / public.max_points(q.kind))
  ) into v
  from questions q
  left join variant_questions vq on vq.question_id = q.id
  left join attempts a on a.variant_id = vq.variant_id and a.is_first and a.finished_at is not null
  where q.id = p_id
  group by q.id, q.kind;
  return v;
end $$;

-- ---------- Контекстер ----------
create or replace function public.admin_save_context(p jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p->>'id','')::bigint;
begin
  perform public._require_admin();
  if p->>'subject' not in ('math','geo') then raise exception 'Пән қате'; end if;
  if coalesce(trim(p->'title'->>'kk'),'') = '' or coalesce(trim(p->'body'->>'kk'),'') = ''
     or coalesce(trim(p->'title'->>'ru'),'') = '' or coalesce(trim(p->'body'->>'ru'),'') = '' then
    raise exception 'Атауы мен мәтіні екі тілде толтырылуы керек';
  end if;
  if v_id is null then
    insert into contexts (key, subject, title, body)
    values (nullif(trim(p->>'key'),''), p->>'subject', p->'title', p->'body') returning id into v_id;
  else
    update contexts set key = nullif(trim(p->>'key'),''), subject = p->>'subject', title = p->'title', body = p->'body' where id = v_id;
    if not found then raise exception 'Контекст табылмады'; end if;
  end if;
  return v_id;
end $$;

-- Барлық сұрақтарды импорт форматында экспорттау (сақтық көшірме үшін)
create or replace function public.admin_export()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return jsonb_build_object(
    'contexts', coalesce((select jsonb_agg(jsonb_build_object('key', coalesce(c.key, 'ctx-' || c.id), 'subject', c.subject, 'title', c.title, 'body', c.body) order by c.id) from contexts c), '[]'),
    'questions', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'subject', q.subject, 'kind', q.kind, 'difficulty', q.difficulty, 'topic', q.topic,
        'context', (select coalesce(c.key, 'ctx-' || c.id) from contexts c where c.id = q.context_id),
        'body', q.body, 'options', q.options, 'rows', q.rows, 'answer', q.answer, 'explanation', q.explanation)) order by q.id)
      from questions q where q.active), '[]'));
end $$;

revoke execute on function public._require_admin() from public, anon;
revoke execute on function public._validate_question(jsonb) from public, anon;
do $$
declare f text;
begin
  foreach f in array array[
    'admin_overview()', 'admin_users(text,int,int)', 'admin_set_role(uuid,text)', 'admin_variants()',
    'admin_variant_questions(bigint)', 'admin_schedule_variant(timestamptz)', 'admin_set_variant_publish(bigint,timestamptz)',
    'admin_delete_variant(bigint)', 'admin_save_question(jsonb)', 'admin_delete_question(bigint)',
    'admin_question_stats(bigint)', 'admin_save_context(jsonb)', 'admin_export()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
