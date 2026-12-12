-- Тест тапсыру: дұрыс жауаптармен максимум балл, қате жауаптармен 0, рейтингке тек бірінші әрекет
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001', 'student@test.kz')
on conflict do nothing;

do $$
declare
  v_variant bigint; v_att uuid; v_ans jsonb; v_max int; r jsonb; v_att2 uuid;
begin
  select id into v_variant from public.variants order by number limit 1;
  perform set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', true);

  -- барлық дұрыс жауаптар
  select jsonb_build_object(
           'math', coalesce(jsonb_object_agg(vq.position::text, q.answer) filter (where vq.subject = 'math'), '{}'),
           'geo',  coalesce(jsonb_object_agg(vq.position::text, q.answer) filter (where vq.subject = 'geo'),  '{}')),
         sum(public.max_points(q.kind))
    into v_ans, v_max
  from public.variant_questions vq join public.questions q on q.id = vq.question_id
  where vq.variant_id = v_variant;

  assert v_max = 100, format('бір нұсқаның максимумы 100 (әр пәннен 50) болуы керек, бар: %s', v_max);

  v_att := public.start_attempt(v_variant);
  -- аяқталмаған әрекет қайта ашылады
  assert public.start_attempt(v_variant) = v_att, 'аяқталмаған әрекет жалғасуы керек';
  perform public.save_answers(v_att, v_ans);
  r := public.submit_attempt(v_att);
  assert (r->>'total')::int = 100, format('толық дұрыс: 100 балл күтілді, бар: %s', r);
  assert (r->>'is_first')::boolean, 'бірінші әрекет';
  -- қайта жіберу нәтижені өзгертпейді
  assert (public.submit_attempt(v_att)->>'total')::int = 100, 'қайта жіберу';

  -- екінші әрекет: бос жауап → 0, рейтингке кірмейді
  v_att2 := public.start_attempt(v_variant);
  assert v_att2 <> v_att, 'жаңа әрекет';
  r := public.submit_attempt(v_att2);
  assert (r->>'total')::int = 0, 'бос жауап 0';
  assert not (r->>'is_first')::boolean, 'екінші әрекет бірінші емес';

  -- аяқталған әрекетке жауап сақталмайды
  begin
    perform public.save_answers(v_att, v_ans);
    assert false, 'аяқталған әрекетке сақтау қате беруі керек';
  exception when raise_exception then null;
  end;

  -- XP: бірінші әрекет толық балл, қайтасы ширегі
  assert (select sum(amount) from public.xp_events where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' and source = 'exam') = 100,
    'exam XP 100';
end $$;
