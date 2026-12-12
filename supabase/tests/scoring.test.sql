-- Бір тапсырманың балын есептеу (score_question)
do $$
declare
  sq text := 'single';
begin
  -- бір жауапты және контекстік: 1 балл
  assert public.score_question('single', '1', '1') = 1, 'single: дұрыс жауап 1 балл';
  assert public.score_question('single', '1', '2') = 0, 'single: қате жауап 0 балл';
  assert public.score_question('context', '3', '3') = 1, 'context: дұрыс жауап 1 балл';
  assert public.score_question('single', '1', null) = 0, 'single: жауапсыз 0';
  assert public.score_question('single', '1', 'null') = 0, 'single: json null 0';
  assert public.score_question('single', '1', '[1]') = 0, 'single: массив қабылданбайды';

  -- сәйкестендіру: әр дұрыс жұп үшін 1 балл
  assert public.score_question('match', '[2,0]', '[2,0]') = 2, 'match: екеуі дұрыс 2';
  assert public.score_question('match', '[2,0]', '[2,1]') = 1, 'match: біреуі дұрыс 1';
  assert public.score_question('match', '[2,0]', '[0,2]') = 0, 'match: екеуі қате 0';
  assert public.score_question('match', '[2,0]', '2') = 0, 'match: массив емес 0';

  -- бірнеше жауапты: қатесіз 2, бір қате 1, екі не одан көп қате 0
  assert public.score_question('multi', '[0,2,4]', '[0,2,4]') = 2, 'multi: толық дұрыс 2';
  assert public.score_question('multi', '[0,2,4]', '[4,2,0]') = 2, 'multi: рет маңызды емес';
  assert public.score_question('multi', '[0,2,4]', '[0,2,4,4]') = 2, 'multi: қайталау есептелмейді';
  assert public.score_question('multi', '[0,2,4]', '[0,2]') = 1, 'multi: біреуі белгіленбеген 1';
  assert public.score_question('multi', '[0,2,4]', '[0,2,4,5]') = 1, 'multi: бір артық 1';
  assert public.score_question('multi', '[0,2,4]', '[0,2,5]') = 0, 'multi: бір ауыстыру = 2 қате, 0';
  assert public.score_question('multi', '[0,2,4]', '[]') = 0, 'multi: бос жауап 0';
  assert public.score_question('multi', '[0,2,4]', '[0,1,2,3,4,5]') = 0, 'multi: бәрін белгілеу 0';

  assert public.max_points('single') = 1 and public.max_points('context') = 1, 'max_points 1';
  assert public.max_points('match') = 2 and public.max_points('multi') = 2, 'max_points 2';
end $$;
