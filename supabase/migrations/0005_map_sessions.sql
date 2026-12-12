-- ============ КАРТА ОЙЫНЫ: нәтижені серверде тексеру ============
-- Бұрын submit_map(p_mode, p_score) браузер жіберген санды тексерусіз қабылдайтын.
-- Енді ойын серверде басталады (start_map), ал аяқталғанда браузер табылған
-- елдердің тізімін жібереді. Ұпайды сервер өзі санайды және уақытпен шектейді.

create table if not exists public.map_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  mode        int not null check (mode in (1,2,5)),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       int
);
create index if not exists map_sessions_user_idx on public.map_sessions (user_id, started_at desc);

alter table public.map_sessions enable row level security;
drop policy if exists "map sessions read own" on public.map_sessions;
create policy "map sessions read own" on public.map_sessions for select to authenticated using (user_id = auth.uid());

-- Ойынға кіретін елдер (src/lib/countries.ts кілттерімен бірдей болуы керек)
create or replace function public.map_country_names()
returns text[] language sql immutable as $$
  select array[
    'Afghanistan', 'Albania', 'Algeria', 'Angola', 'Argentina', 'Armenia',
    'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bangladesh', 'Belarus',
    'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herz.',
    'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi',
    'Cambodia', 'Cameroon', 'Canada', 'Central African Rep.', 'Chad', 'Chile',
    'China', 'Colombia', 'Congo', 'Costa Rica', 'Côte d''Ivoire', 'Croatia',
    'Cuba', 'Cyprus', 'Czechia', 'Dem. Rep. Congo', 'Denmark', 'Djibouti',
    'Dominican Rep.', 'Ecuador', 'Egypt', 'El Salvador', 'Eq. Guinea', 'Eritrea',
    'Estonia', 'eSwatini', 'Ethiopia', 'Fiji', 'Finland', 'France',
    'Gabon', 'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece',
    'Guatemala', 'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras',
    'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq',
    'Ireland', 'Israel', 'Italy', 'Jamaica', 'Japan', 'Jordan',
    'Kazakhstan', 'Kenya', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia',
    'Lebanon', 'Lesotho', 'Liberia', 'Libya', 'Lithuania', 'Luxembourg',
    'Macedonia', 'Madagascar', 'Malawi', 'Malaysia', 'Mali', 'Mauritania',
    'Mexico', 'Moldova', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique',
    'Myanmar', 'Namibia', 'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua',
    'Niger', 'Nigeria', 'North Korea', 'Norway', 'Oman', 'Pakistan',
    'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland',
    'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saudi Arabia',
    'Senegal', 'Serbia', 'Sierra Leone', 'Slovakia', 'Slovenia', 'Solomon Is.',
    'Somalia', 'South Africa', 'South Korea', 'S. Sudan', 'Spain', 'Sri Lanka',
    'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria', 'Tajikistan',
    'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Trinidad and Tobago', 'Tunisia',
    'Turkey', 'Turkmenistan', 'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom',
    'United States of America', 'Uruguay', 'Uzbekistan', 'Vanuatu', 'Venezuela', 'Vietnam',
    'Yemen', 'Zambia', 'Zimbabwe'
  ]::text[];
$$;

-- Ойынды бастау: ашық қалған ескі ойындар нөлмен жабылады
create or replace function public.start_map(p_mode int)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Кіру қажет'; end if;
  if p_mode not in (1,2,5) then raise exception 'Режим қате'; end if;
  -- сағатына 60 ойыннан артық емес
  if (select count(*) from map_sessions where user_id = auth.uid() and started_at > now() - interval '1 hour') >= 60 then
    raise exception 'Тым көп ойын. Біраз күтіңіз';
  end if;
  update map_sessions set finished_at = now(), score = 0
  where user_id = auth.uid() and finished_at is null;
  insert into map_sessions (user_id, mode) values (auth.uid(), p_mode) returning id into v_id;
  return v_id;
end $$;

-- Ойынды аяқтау: p_found — табылған елдердің картадағы (ағылшынша) атаулары
drop function if exists public.submit_map(int, int);
create or replace function public.submit_map(p_session uuid, p_found text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare s map_sessions%rowtype; v_elapsed int; v_score int; v_best int;
begin
  select * into s from map_sessions where id = p_session and user_id = auth.uid() for update;
  if not found then raise exception 'Ойын табылмады'; end if;
  if s.finished_at is not null then raise exception 'Ойын аяқталған'; end if;

  -- режим уақытынан 2 минуттан артық кешіккен нәтиже қабылданбайды
  -- (ашық қалған ойын келесі start_map кезінде жабылады)
  if now() > s.started_at + make_interval(mins => s.mode) + interval '2 minutes' then
    raise exception 'Уақыт өтіп кетті';
  end if;
  -- ойынның нақты ұзақтығы, секундпен (режим уақытынан аспайды)
  v_elapsed := least(extract(epoch from now() - s.started_at)::int, s.mode * 60);

  -- тек тізімдегі, қайталанбайтын елдер саналады
  select count(distinct f) into v_score
  from unnest(coalesce(p_found, '{}')) f
  where f = any(public.map_country_names());

  -- секундына 1 елден, минутына 45 елден және барлығы 200-ден аспайды
  v_score := least(v_score, v_elapsed, s.mode * 45, 200);

  update map_sessions set finished_at = now(), score = v_score where id = s.id;
  insert into map_scores (user_id, mode, score) values (auth.uid(), s.mode, v_score);
  if v_score > 0 then
    insert into xp_events (user_id, amount, source) values (auth.uid(), v_score, 'map');
  end if;
  select max(score) into v_best from map_scores where user_id = auth.uid() and mode = s.mode;
  return jsonb_build_object('best', v_best, 'xp', v_score, 'score', v_score);
end $$;

revoke execute on function public.start_map(int) from public, anon;
revoke execute on function public.submit_map(uuid, text[]) from public, anon;
grant execute on function public.start_map(int) to authenticated;
grant execute on function public.submit_map(uuid, text[]) to authenticated;
