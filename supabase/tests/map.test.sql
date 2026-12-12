-- Карта ойыны: ұпайды сервер санайды және уақытпен шектейді
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000002', 'map@test.kz')
on conflict do nothing;

do $$
declare v_s uuid; r jsonb;
begin
  perform set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000002', true);
  assert array_length(public.map_country_names(), 1) = 165, 'ойында 165 ел';

  -- бірден жіберу: уақыт өтпеген, ұпай 0
  r := public.submit_map(public.start_map(1), array['Kazakhstan', 'Russia', 'China']);
  assert (r->>'score')::int = 0, format('бірден жіберу 0 болуы керек: %s', r);

  -- 61 секунд өткен 1 минуттық ойын: барлық ел + жалған атаулар → 45-тен аспайды
  v_s := public.start_map(1);
  update public.map_sessions set started_at = now() - interval '61 seconds' where id = v_s;
  r := public.submit_map(v_s, array['Kazakhstan', 'Kazakhstan', 'Narnia'] || public.map_country_names());
  assert (r->>'score')::int = 45, format('1 минутқа ең көбі 45: %s', r);

  -- 20 секундтан кейін тоқтатылған ойын: 3 нақты ел + қайталау + жалған → 3
  v_s := public.start_map(2);
  update public.map_sessions set started_at = now() - interval '20 seconds' where id = v_s;
  r := public.submit_map(v_s, array['Kazakhstan', 'Kazakhstan', 'Narnia', 'Russia', 'Côte d''Ivoire']);
  assert (r->>'score')::int = 3, format('3 ел күтілді: %s', r);

  -- бір ойынды екі рет жіберуге болмайды
  begin
    perform public.submit_map(v_s, array['Kazakhstan']);
    assert false, 'қайта жіберу қате беруі керек';
  exception when raise_exception then null;
  end;

  -- кешіккен нәтиже қабылданбайды
  v_s := public.start_map(1);
  update public.map_sessions set started_at = now() - interval '10 minutes' where id = v_s;
  begin
    perform public.submit_map(v_s, array['Kazakhstan']);
    assert false, 'кешіккен нәтиже қате беруі керек';
  exception when raise_exception then null;
  end;

  -- басқа пайдаланушының ойыны табылмайды
  v_s := public.start_map(1);
  perform set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', true);
  begin
    perform public.submit_map(v_s, array['Kazakhstan']);
    assert false, 'бөтен ойын қате беруі керек';
  exception when raise_exception then null;
  end;
end $$;

-- anon рөлі ойын бастай алмайды
set role anon;
do $$ begin
  perform public.start_map(1);
  assert false, 'anon рұқсатсыз';
exception when insufficient_privilege then null;
end $$;
reset role;
