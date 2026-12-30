-- Undoes database/migrations/2026-12-30-screening-state.sql. First put back the pages and workflows of the version before it:
-- the newer workflows need these columns. Applicants, current results and HR stages stay as they are.
-- It deletes the copies of replaced results and the reasons for unused evaluation cases. Save them first if you want to keep them:
--   create table screening_history_backup as select * from public.screening_history;
--   alter table screening_history_backup enable row level security;

begin;
drop trigger if exists keep_old_screening on public.screenings;
drop function if exists public.keep_old_screening();
drop function if exists public.needs_screening(public.candidates);
drop function if exists public.outdated(public.screenings);
drop table if exists public.screening_history;
alter table public.screenings drop column if exists job_title, drop column if exists requirements, drop column if exists run_id, drop column if exists cv_truncated;
alter table if exists public.eval_runs drop column if exists generated_issues;
commit;
