-- Jetik: әкімші аккаунтын бекіту. SQL Editor-де бір рет орындаңыз.
-- Алдымен Supabase → Authentication → Users → Add user → Create new user арқылы
-- әкімші поштасы мен паролін жасаңыз ("Auto Confirm User" белгіленсін).
-- Төмендегі поштаны сол поштамен ауыстырыңыз.

-- 1) Барлық басқа аккаунттардан әкімші құқығын алу
update public.profiles set role = 'student'
where role = 'admin'
  and id <> (select id from auth.users where email = 'admin@jetik.kz');

-- 2) Әкімші аккаунтына құқық беру
update public.profiles set role = 'admin', first_name = coalesce(first_name, 'Әкімші'), last_name = coalesce(last_name, 'Jetik')
where id = (select id from auth.users where email = 'admin@jetik.kz');

-- 3) Тексеру: тек бір жол шығуы керек
select u.email, p.role from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin';
