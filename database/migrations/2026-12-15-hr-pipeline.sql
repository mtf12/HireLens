-- HR pipeline migration (2026-12-15): job fields, candidate stage and interview fields, public read of open jobs, application_count. Safe to run twice.

alter table public.jobs add column if not exists status text not null default 'open';
alter table public.jobs add column if not exists department text;
alter table public.jobs add column if not exists work_location text;
alter table public.jobs add column if not exists contract_type text;
alter table public.jobs add column if not exists salary_min numeric;
alter table public.jobs add column if not exists salary_max numeric;
alter table public.jobs add column if not exists show_salary boolean not null default false;
alter table public.jobs add column if not exists deadline date;

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check check (status in ('draft', 'open', 'closed', 'archived'));
alter table public.jobs drop constraint if exists jobs_work_location_check;
alter table public.jobs add constraint jobs_work_location_check check (work_location in ('remote', 'onsite', 'hybrid'));
alter table public.jobs drop constraint if exists jobs_contract_type_check;
alter table public.jobs add constraint jobs_contract_type_check check (contract_type in ('full_time', 'part_time', 'temporary'));
alter table public.jobs drop constraint if exists jobs_salary_range_check;
alter table public.jobs add constraint jobs_salary_range_check check (salary_min is null or salary_max is null or salary_min <= salary_max);

alter table public.candidates add column if not exists stage text;
alter table public.candidates add column if not exists stage_reason text;
alter table public.candidates add column if not exists stage_changed_at timestamptz;
alter table public.candidates add column if not exists hr_notes text;
alter table public.candidates add column if not exists interview_at timestamptz;
alter table public.candidates add column if not exists interview_type text;
alter table public.candidates add column if not exists interviewer text;
alter table public.candidates add column if not exists meeting_link text;
alter table public.candidates add column if not exists interview_scores jsonb;
alter table public.candidates add column if not exists interview_notes text;
alter table public.candidates add column if not exists visa_status text;
alter table public.candidates add column if not exists notice_period text;
alter table public.candidates add column if not exists expected_salary numeric;
alter table public.candidates add column if not exists linkedin_url text;

alter table public.candidates drop constraint if exists candidates_stage_check;
alter table public.candidates add constraint candidates_stage_check check (stage in ('new', 'screened', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'));
alter table public.candidates drop constraint if exists candidates_interview_type_check;
alter table public.candidates add constraint candidates_interview_type_check check (interview_type in ('hr', 'technical'));
alter table public.candidates drop constraint if exists candidates_visa_status_check;
alter table public.candidates add constraint candidates_visa_status_check check (visa_status in ('visit', 'family_residence', 'employment_residence', 'needs_visa'));
alter table public.candidates drop constraint if exists candidates_notice_period_check;
alter table public.candidates add constraint candidates_notice_period_check check (notice_period in ('immediate', '1_week', '2_weeks', '1_month', '2_months_plus'));
alter table public.candidates drop constraint if exists candidates_expected_salary_check;
alter table public.candidates add constraint candidates_expected_salary_check check (expected_salary is null or expected_salary >= 0);
alter table public.candidates drop constraint if exists candidates_linkedin_url_check;
alter table public.candidates add constraint candidates_linkedin_url_check check (linkedin_url is null or linkedin_url like 'https://%');

-- Public pages read open jobs straight from Supabase with the anon key; no anon writes.
alter table public.jobs enable row level security;
drop policy if exists "Public can read open jobs" on public.jobs;
create policy "Public can read open jobs" on public.jobs for select to anon using (status = 'open');

-- application_count: how many applications share this applicant's email (any job). Used by GET /candidates as select=...,application_count
create or replace function public.application_count(candidate public.candidates)
returns bigint
language sql
stable
as $$
  select count(*) from public.candidates c where lower(c.email) = lower(candidate.email);
$$;

revoke execute on function public.application_count(public.candidates) from public, anon, authenticated;
grant execute on function public.application_count(public.candidates) to service_role;
