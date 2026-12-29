-- Demo safety and request limits (2026-12-29): demo-only applicants, request limits, one screening run at a time, upload limits on the bucket.
-- Safe to run twice. It changes no existing applicant: nobody is marked as a demo applicant here.

-- In demo mode n8n shows and changes only the applicants marked true. Mark only fictional ones.
alter table public.candidates add column if not exists is_demo boolean not null default false;

-- One application per person and position, whatever the letter case of the email.
create unique index if not exists candidates_job_email_lower_unique on public.candidates (job_id, lower(email));

-- The bucket itself refuses anything that is not a PDF of at most 5 MB.
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['application/pdf'] where id = 'cvs';

-- Counters for the public endpoints. The client address is stored only as a hash, and only until the counter ends.
create table if not exists public.request_limits (
  key text primary key,
  used int not null,
  ends_at timestamptz not null
);
alter table public.request_limits enable row level security;

-- Adds one use to a counter and returns the new number; a counter that has ended starts again from 1.
create or replace function public.count_request(p_key text, p_length interval)
returns int
language sql
set search_path = ''
as $$
  insert into public.request_limits as r (key, used, ends_at) values (p_key, 1, now() + p_length)
  on conflict (key) do update
    set used = case when r.ends_at <= now() then 1 else r.used + 1 end,
        ends_at = case when r.ends_at <= now() then now() + p_length else r.ends_at end
  returning used;
$$;

-- Counts one request for a client (per hour) and for everyone (per day); {"allowed": false} when either is used up.
create or replace function public.take_request(p_action text, p_client text, p_client_per_hour int, p_total_per_day int)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  client_key text := p_action || ':' || encode(sha256(convert_to(p_client, 'UTF8')), 'hex');
begin
  delete from public.request_limits where ends_at <= now();
  if public.count_request(client_key, interval '1 hour') > p_client_per_hour then
    return jsonb_build_object('allowed', false);
  end if;
  return jsonb_build_object('allowed', public.count_request(p_action || ':all', interval '1 day') <= p_total_per_day);
end;
$$;

-- Which screening run holds the lock.
alter table public.request_limits add column if not exists holder text;

-- Takes the screening lock for one run, or extends it when that run already holds it; {"locked": false} while another run holds it.
-- The lock ends by itself, so a run that crashed doesn't block screening for good.
create or replace function public.lock_screening(p_run text, p_seconds int)
returns jsonb
language sql
set search_path = ''
as $$
  with taken as (
    insert into public.request_limits as r (key, used, ends_at, holder)
    values ('screening:running', 1, now() + make_interval(secs => p_seconds), p_run)
    on conflict (key) do update set ends_at = excluded.ends_at, holder = excluded.holder
      where r.ends_at <= now() or r.holder = excluded.holder
    returning key
  )
  select jsonb_build_object('locked', count(*) > 0) from taken;
$$;

-- Releases the lock, only when this run still holds it.
create or replace function public.unlock_screening(p_run text)
returns jsonb
language sql
set search_path = ''
as $$
  with removed as (delete from public.request_limits where key = 'screening:running' and holder = p_run returning key)
  select jsonb_build_object('unlocked', count(*) > 0) from removed;
$$;

revoke execute on function public.count_request(text, interval) from public, anon, authenticated;
revoke execute on function public.take_request(text, text, int, int) from public, anon, authenticated;
revoke execute on function public.lock_screening(text, int) from public, anon, authenticated;
revoke execute on function public.unlock_screening(text) from public, anon, authenticated;
grant execute on function public.count_request(text, interval) to service_role;
grant execute on function public.take_request(text, text, int, int) to service_role;
grant execute on function public.lock_screening(text, int) to service_role;
grant execute on function public.unlock_screening(text) to service_role;

alter function public.application_count(public.candidates) set search_path = '';
