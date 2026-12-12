-- Достар және нұсқаны бірге талдау
insert into auth.users (id, email) values
  ('cccccccc-0000-0000-0000-000000000001', 'aru@test.kz'),
  ('cccccccc-0000-0000-0000-000000000002', 'bek@test.kz'),
  ('cccccccc-0000-0000-0000-000000000003', 'stranger@test.kz')
on conflict do nothing;

do $$
declare
  A uuid := 'cccccccc-0000-0000-0000-000000000001';
  B uuid := 'cccccccc-0000-0000-0000-000000000002';
  S uuid := 'cccccccc-0000-0000-0000-000000000003';
  code_b text; v_var bigint; v_room uuid; r jsonb; n int;
begin
  -- әр профильге бірегей 6 таңбалы код беріледі
  assert (select count(*) from public.profiles where friend_code is null) = 0, 'барлығында код бар';
  select friend_code into code_b from public.profiles where id = B;
  assert length(code_b) = 6, 'код 6 таңба';

  -- A → B сұраныс, B қабылдайды
  perform set_config('test.uid', A::text, true);
  assert public.add_friend(lower(code_b)) = 'pending', 'сұраныс жіберілді (кіші әріппен де)';
  assert public.add_friend(code_b) = 'pending', 'қайталау қате бермейді';
  begin perform public.add_friend((select friend_code from public.profiles where id = A)); assert false, 'өзін қоса алмайды';
  exception when raise_exception then null; end;
  begin perform public.add_friend('ZZZZZZ0'); assert false, 'жоқ код';
  exception when raise_exception then null; end;

  perform set_config('test.uid', B::text, true);
  assert (select status from public.my_friends() where user_id = A) = 'incoming', 'B-ға келген сұраныс';
  perform public.respond_friend(A, true);
  assert (select status from public.my_friends() where user_id = A) = 'friend', 'достасты';

  perform set_config('test.uid', A::text, true);
  assert (select status from public.my_friends() where user_id = B) = 'friend', 'A үшін де дос';
  assert (select count(*) from public.friends_leaderboard()) = 2, 'достар рейтингінде 2 адам';

  -- талдау бөлмесі: алдымен тест тапсыру керек
  select id into v_var from public.variants order by number limit 1;
  begin perform public.create_review(v_var, array[B]); assert false, 'тапсырмай бөлме ашуға болмайды';
  exception when raise_exception then null; end;

  insert into public.attempts (user_id, variant_id, deadline, answers, finished_at, score_math, score_geo, total, is_first)
  values (A, v_var, now(), '{"math":{"1":0},"geo":{}}', now(), 10, 20, 30, true);

  -- бөгде адамды шақыруға болмайды
  begin perform public.create_review(v_var, array[S]); assert false, 'бөгде адам';
  exception when raise_exception then null; end;

  v_room := public.create_review(v_var, array[B]);
  r := public.get_review(v_room);
  assert (r->>'unlocked')::boolean, 'A үшін ашық';
  assert jsonb_array_length(r->'questions') = 80, '80 тапсырма';
  assert jsonb_array_length(r->'members') = 2, '2 мүше';

  -- B әлі тапсырмаған: жауаптар жабық
  perform set_config('test.uid', B::text, true);
  r := public.get_review(v_room);
  assert not (r->>'unlocked')::boolean, 'B үшін жабық';
  assert jsonb_array_length(r->'questions') = 0, 'B жауаптарды көрмейді';
  assert not exists (select 1 from jsonb_array_elements(r->'members') m where m->'answers' <> 'null'), 'мүшелердің жауабы да жабық';

  -- бөгде адам бөлмені көрмейді
  perform set_config('test.uid', S::text, true);
  begin perform public.get_review(v_room); assert false, 'бөгде адамға жабық';
  exception when raise_exception then null; end;
end $$;

-- RLS: хабарламаны тек мүше жаза және оқи алады
set role authenticated;
do $$
declare v_room uuid; n int;
begin
  perform set_config('test.uid', 'cccccccc-0000-0000-0000-000000000002', true);
  select id into v_room from public.review_rooms limit 1;
  insert into public.review_messages (room_id, user_id, subject, position, body) values (v_room, 'cccccccc-0000-0000-0000-000000000002', 'math', 1, 'Бұл есепті қалай шығардың?');

  perform set_config('test.uid', 'cccccccc-0000-0000-0000-000000000003', true);
  select count(*) into n from public.review_messages; assert n = 0, 'бөгде адам хабарламаны көрмейді';
  begin
    insert into public.review_messages (room_id, user_id, body) values (v_room, 'cccccccc-0000-0000-0000-000000000003', 'спам');
    assert false, 'бөгде адам жаза алмайды';
  exception when insufficient_privilege then null; end;

  perform set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', true);
  select count(*) into n from public.review_messages; assert n = 1, 'мүше хабарламаны көреді';
  assert (select messages from public.my_reviews() limit 1) = 1, 'my_reviews';

  -- A достықты бұзады
  perform public.remove_friend('cccccccc-0000-0000-0000-000000000002');
  assert not exists (select 1 from public.my_friends()), 'дос жоқ';
end $$;
reset role;
