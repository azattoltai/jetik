-- Әкімші функциялары: рұқсат, сұрақ сақтау/тексеру, нұсқа жоспарлау, рөлдер
insert into auth.users (id, email) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'admin@test.kz'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'pupil@test.kz')
on conflict do nothing;
update public.profiles set role = 'admin', first_name = 'Әкімші' where id = 'bbbbbbbb-0000-0000-0000-000000000001';

do $$
declare v jsonb; v_id bigint; v_ctx bigint; v_var bigint; r text; n int;
begin
  -- оқушыға рұқсат жоқ
  perform set_config('test.uid', 'bbbbbbbb-0000-0000-0000-000000000002', true);
  begin perform public.admin_overview(); assert false, 'оқушыға шолу жабық';
  exception when raise_exception then null; end;

  -- әкімші, бірақ Google арқылы кірген (пароль емес) → рұқсат жоқ
  perform set_config('test.uid', 'bbbbbbbb-0000-0000-0000-000000000001', true);
  perform set_config('test.jwt', '{"amr":[{"method":"oauth"}]}', true);
  begin perform public.admin_overview(); assert false, 'паролсіз сессияға әкімші панелі жабық';
  exception when raise_exception then null; end;

  -- пароль арқылы кірген әкімші
  perform set_config('test.jwt', '{"amr":[{"method":"password","timestamp":1}]}', true);

  -- шолу
  v := public.admin_overview();
  assert (v->>'questions')::int >= 330, format('сұрақтар саны: %s', v->>'questions');
  assert (v->'coverage'->'math'->>'single')::int >= 100, 'математика бір жауапты ≥ 100';
  assert (v->'coverage'->'geo'->>'contexts')::int >= 5, 'география контекстері ≥ 5';

  -- пайдаланушылар және іздеу (пароль хэші қайтарылмайды)
  assert (select count(*) from public.admin_users('pupil@', 50, 0)) = 1, 'email бойынша іздеу';
  assert (select provider from public.admin_users('pupil@', 50, 0)) = 'email', 'кіру тәсілі';

  -- рөлді API арқылы өзгерту мүмкін емес (тек SQL Editor)
  update public.profiles set role = 'admin' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
  assert (select role from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'student', 'рөл өзгермейді';

  -- жаңа бір жауапты сұрақ
  v_id := public.admin_save_question(jsonb_build_object(
    'subject','math','kind','single','difficulty','A','topic','Тест',
    'body', jsonb_build_object('kk','2 + 2 = ?','ru','2 + 2 = ?'),
    'options', jsonb_build_array(jsonb_build_object('kk','3','ru','3'), jsonb_build_object('kk','4','ru','4'),
                                 jsonb_build_object('kk','5','ru','5'), jsonb_build_object('kk','6','ru','6')),
    'answer', 1));
  assert (select answer from public.questions where id = v_id) = '1'::jsonb, 'сұрақ сақталды';

  -- жаңарту: деңгей мен жауап
  perform public.admin_save_question((select to_jsonb(q) from public.questions q where id = v_id) || '{"difficulty":"B","answer":2}');
  assert (select difficulty from public.questions where id = v_id) = 'B', 'деңгей жаңарды';

  -- қате сұрақтар қабылданбайды
  begin
    perform public.admin_save_question(jsonb_build_object('subject','math','kind','single','difficulty','A',
      'body', jsonb_build_object('kk','x','ru','x'),
      'options', jsonb_build_array(jsonb_build_object('kk','1','ru','1')), 'answer', 0));
    assert false, '1 нұсқалы сұрақ қабылданбауы керек';
  exception when raise_exception then null; end;
  begin
    perform public.admin_save_question((select to_jsonb(q) from public.questions q where id = v_id) || '{"answer":7}');
    assert false, 'жауап индексі 0–3';
  exception when raise_exception then null; end;
  begin
    perform public.admin_save_question((select to_jsonb(q) from public.questions q where id = v_id) || '{"kind":"context","context_id":null}');
    assert false, 'контекстсіз контекстік сұрақ';
  exception when raise_exception then null; end;

  -- контекст және контекстік сұрақ
  v_ctx := public.admin_save_context('{"subject":"math","title":{"kk":"Т","ru":"Т"},"body":{"kk":"Мәтін","ru":"Текст"}}');
  perform public.admin_save_question((select to_jsonb(q) from public.questions q where id = v_id) || jsonb_build_object('kind','context','context_id',v_ctx));
  assert (select context_id from public.questions where id = v_id) = v_ctx, 'контекст тағайындалды';

  -- қолданылмаған сұрақ өшіріледі
  r := public.admin_delete_question(v_id);
  assert r = 'deleted' and not exists (select 1 from public.questions where id = v_id), 'өшірілді';

  -- нұсқада қолданылған сұрақ тек белсенсіз болады
  select question_id into v_id from public.variant_questions limit 1;
  assert public.admin_delete_question(v_id) = 'deactivated', 'белсенсіз';
  assert not (select active from public.questions where id = v_id), 'active = false';
  update public.questions set active = true where id = v_id;

  -- болашаққа жоспарланған нұсқа
  v_var := public.admin_schedule_variant(now() + interval '3 days');
  assert (select publish_at > now() from public.variants where id = v_var), 'болашақ нұсқа';
  assert (select count(*) from public.admin_variant_questions(v_var)) = 80, '80 тапсырма';
  perform public.admin_set_variant_publish(v_var, now() + interval '5 days');
  perform public.admin_delete_variant(v_var);
  assert not exists (select 1 from public.variants where id = v_var), 'нұсқа өшірілді';

  -- оқушы 1-нұсқаны толық дұрыс тапсырды
  select id into v_var from public.variants order by number limit 1;
  delete from public.attempts where variant_id = v_var;
  insert into public.attempts (user_id, variant_id, deadline, answers, finished_at, score_math, score_geo, total, is_first)
  select 'bbbbbbbb-0000-0000-0000-000000000002', v_var, now() + interval '1 hour',
         jsonb_build_object(
           'math', jsonb_object_agg(vq.position::text, q.answer) filter (where vq.subject = 'math'),
           'geo',  jsonb_object_agg(vq.position::text, q.answer) filter (where vq.subject = 'geo')),
         now(), 50, 50, 100, true
  from public.variant_questions vq join public.questions q on q.id = vq.question_id
  where vq.variant_id = v_var;

  -- тапсырылған нұсқаны өшіруге болмайды
  begin perform public.admin_delete_variant(v_var); assert false, 'тапсырылған нұсқа өшпейді';
  exception when raise_exception then null; end;

  -- статистика
  select count(*) into n from public.admin_variant_questions(v_var) where answered > 0 and avg_pct = 100;
  assert n = 80, format('барлық тапсырма 100%% болуы керек, бар: %s', n);
  assert (select avg_total from public.admin_variants() where id = v_var) = 100, 'орташа балл 100';

  -- экспорт импорт форматымен үйлесімді
  v := public.admin_export();
  assert jsonb_array_length(v->'questions') = (select count(*) from public.questions where active), 'экспорт толық';
end $$;
