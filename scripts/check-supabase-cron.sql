-- SameThing Supabase smoke check — read-only; safe to run in Supabase SQL Editor.
-- PASS means the scheduled publisher is enabled, ran successfully recently,
-- and the v4 tables/columns needed by the app are present.
with checks as (
  select
    'Cron job active every minute' as check_name,
    exists (
      select 1
      from cron.job
      where jobname = 'publish-scheduled-things'
        and active
        and schedule = '* * * * *'
    ) as passed,
    'publish-scheduled-things / * * * * *' as details
  union all
  select
    'Cron ran successfully within 5 minutes',
    exists (
      select 1
      from cron.job_run_details r
      join cron.job j on j.jobid = r.jobid
      where j.jobname = 'publish-scheduled-things'
        and r.status = 'succeeded'
        and r.start_time >= now() - interval '5 minutes'
    ),
    coalesce((
      select r.status || ' at ' || r.start_time::text
      from cron.job_run_details r
      join cron.job j on j.jobid = r.jobid
      where j.jobname = 'publish-scheduled-things'
      order by r.start_time desc
      limit 1
    ), 'No cron run recorded yet')
  union all
  select
    'scheduled_things exists with RLS enabled',
    exists (
      select 1 from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'scheduled_things'
        and c.relkind = 'r' and c.relrowsecurity
    ),
    'public.scheduled_things'
  union all
  select
    'parental_consents exists with RLS enabled',
    exists (
      select 1 from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'parental_consents'
        and c.relkind = 'r' and c.relrowsecurity
    ),
    'public.parental_consents'
  union all
  select
    'comment audience columns exist',
    (select count(*) = 2
     from information_schema.columns
     where table_schema = 'public'
       and (table_name, column_name) in (
         ('things', 'comment_audience'),
         ('scheduled_things', 'comment_audience')
       )),
    'things + scheduled_things'
  union all
  select
    'scheduled publisher function exists',
    to_regprocedure('public.publish_due_things()') is not null,
    'public.publish_due_things()'
  union all
  select
    'comment audience function exists',
    to_regprocedure('public.can_comment_thing(uuid)') is not null,
    'public.can_comment_thing(uuid)'
  union all
  select
    'data export categories column exists',
    exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'account_data_requests'
        and column_name = 'categories'
    ),
    'public.account_data_requests.categories'
), results as (
  select check_name, passed, details from checks
  union all
  select 'OVERALL', bool_and(passed),
         case when bool_and(passed) then 'All checks passed' else 'One or more checks failed' end
  from checks
)
select check_name,
       case when passed then 'PASS' else 'FAIL' end as result,
       details
from results
order by case when check_name = 'OVERALL' then 0 else 1 end, check_name;
