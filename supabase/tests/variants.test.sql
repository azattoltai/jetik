-- Нұсқа құрылымы: әр пәннен 40 тапсырма, ҰТО форматы бойынша
do $$
declare v record; n int; bad int;
begin
  assert (select count(*) from public.variants) >= 2, 'seed кемінде 2 нұсқа құруы керек';
  for v in select id from public.variants loop
    for n in select 1 loop
      assert (select count(*) from public.variant_questions where variant_id = v.id and subject = 'math') = 40, 'математика 40 тапсырма';
      assert (select count(*) from public.variant_questions where variant_id = v.id and subject = 'geo') = 40, 'география 40 тапсырма';
    end loop;
    select count(*) into bad from public.variant_questions vq join public.questions q on q.id = vq.question_id
    where vq.variant_id = v.id and not (
      (vq.position between 1 and 25 and q.kind = 'single') or
      (vq.position between 26 and 30 and q.kind = 'context') or
      (vq.position between 31 and 35 and q.kind = 'match') or
      (vq.position between 36 and 40 and q.kind = 'multi'));
    assert bad = 0, format('нұсқа %s: тапсырма түрі орнына сай емес (%s)', v.id, bad);
    -- бір нұсқада сұрақ қайталанбайды
    assert (select count(*) = count(distinct question_id) from public.variant_questions where variant_id = v.id), 'сұрақ қайталанбауы керек';
    -- пәні сай келеді
    assert not exists (select 1 from public.variant_questions vq join public.questions q on q.id = vq.question_id
                       where vq.variant_id = v.id and q.subject <> vq.subject), 'пән сәйкес болуы керек';
    -- 26–30 бір контекстен
    assert (select count(distinct q.context_id) from public.variant_questions vq join public.questions q on q.id = vq.question_id
            where vq.variant_id = v.id and vq.subject = 'math' and vq.position between 26 and 30) = 1, 'математика контексі біреу';
  end loop;

  -- жаңа нұсқа да құрылады (сұрақтар жеткілікті)
  perform public.generate_variant(now());
end $$;
