-- Screening state (2026-12-30): what each AI result was based on, which run saved it, and a copy of every result that is replaced.
-- Run it before importing the workflows of the same version: they need these columns. The older workflows keep working with it.
-- Safe to run twice. It deletes nothing and changes no score, status, reason or HR stage. To undo it: database/rollback/2026-12-30-screening-state.sql

-- The position text the AI compared the CV with, the run that saved the result, and whether the CV was too long to read in full.
alter table public.screenings add column if not exists job_title text;
alter table public.screenings add column if not exists requirements text;
alter table public.screenings add column if not exists run_id text;
alter table public.screenings add column if not exists cv_truncated boolean not null default false;

-- Results saved before this file never recorded the position text. They are taken as matching the text the position has today,
-- so an edit made before this file is not detected. Screen those applicants again if a position was edited after its screening.
update public.screenings s
set job_title = j.title, requirements = j.requirements, cv_truncated = substr(coalesce(c.cv_text, ''), 15001) ~ '\S'
from public.jobs j, public.candidates c
where j.id = s.job_id and c.id = s.candidate_id and s.requirements is null;

-- True when the title or requirements changed after the screening; both go to the AI. Other fields, spaces at the ends and
-- the kind of line break don't count, and putting the old text back makes the result current again.
create or replace function public.outdated(screening public.screenings)
returns boolean
language sql
stable
set search_path = ''
as $$
  select row(btrim(j.title), btrim(replace(j.requirements, chr(13), ''), E' \n'))
    is distinct from row(btrim(screening.job_title), btrim(replace(screening.requirements, chr(13), ''), E' \n'))
  from public.jobs j where j.id = screening.job_id;
$$;

-- True when an applicant has no result for the position as it is now. "Screen with AI" picks these.
create or replace function public.needs_screening(candidate public.candidates)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not exists (select 1 from public.screenings s where s.candidate_id = candidate.id and s.job_id = candidate.job_id and not public.outdated(s));
$$;

-- Screening again replaces the result, so the old one is copied here first. Deleting an applicant also deletes the copies.
create table if not exists public.screening_history (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  replaced_at timestamptz not null default now(),
  result jsonb not null
);
create index if not exists screening_history_candidate on public.screening_history (candidate_id);
alter table public.screening_history enable row level security;

create or replace function public.keep_old_screening()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.screening_history (candidate_id, result) values (old.candidate_id, to_jsonb(old));
  return new;
end;
$$;
drop trigger if exists keep_old_screening on public.screenings;
create trigger keep_old_screening before update of score, status, reason on public.screenings
  for each row execute function public.keep_old_screening();

-- Generated evaluation cases that could not be used, with the reason (workflow 7).
alter table if exists public.eval_runs add column if not exists generated_issues jsonb;

revoke all on public.screening_history from anon, authenticated;
revoke execute on function public.outdated(public.screenings) from public, anon, authenticated;
revoke execute on function public.needs_screening(public.candidates) from public, anon, authenticated;
revoke execute on function public.keep_old_screening() from public, anon, authenticated;
grant execute on function public.outdated(public.screenings) to service_role;
grant execute on function public.needs_screening(public.candidates) to service_role;
