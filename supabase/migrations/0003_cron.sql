-- Jetik: кесте бойынша автоматты тапсырмалар (pg_cron)
-- Алдымен Supabase → Database → Extensions бөлімінде pg_cron қосылғанын тексеріңіз.
-- Уақыт UTC бойынша: Алматы = UTC+5.

create extension if not exists pg_cron;

-- Жаңа нұсқа: дүйсенбі және бейсенбі 09:00 (Алматы) = 04:00 UTC
select cron.unschedule(jobid) from cron.job where jobname in ('bilimal-variant-mon','bilimal-variant-thu','bilimal-close-week');

select cron.schedule('bilimal-variant-mon', '0 4 * * 1', $$select public.generate_variant(now())$$);
select cron.schedule('bilimal-variant-thu', '0 4 * * 4', $$select public.generate_variant(now())$$);

-- Апта қорытындысы: дүйсенбі 00:05 (Алматы) = жексенбі 19:05 UTC
select cron.schedule('bilimal-close-week', '5 19 * * 0', $$select public.close_week()$$);
