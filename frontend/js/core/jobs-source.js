// Loading the public positions from n8n (/jobs) or straight from Supabase, chosen by USE_SUPABASE_JOBS.

// True when config.js asks for Supabase and has its address and public key.
function usesSupabase() {
  const config = window.CV_CONFIG;
  return Boolean(config.USE_SUPABASE_JOBS && config.SUPABASE_URL && config.SUPABASE_ANON_KEY);
}

// Read rows from the Supabase REST API with the public (anon) key.
async function supabaseGet(query) {
  const config = window.CV_CONFIG;
  try {
    const res = await fetch(config.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/jobs?' + query, {
      headers: { apikey: config.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + config.SUPABASE_ANON_KEY },
    });
    const data = res.ok ? await res.json() : null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

// Fetch every position from whichever source config.js chose.
function fetchJobs() {
  return usesSupabase() ? supabaseGet('status=eq.open&select=*') : api('/jobs');
}

// Fetch the open positions for applicants and save them; returns { ok, jobs }.
async function loadPublicJobs() {
  const res = await fetchJobs();
  if (!res.ok) return { ok: false, jobs: [] };
  const jobs = rows(res.data);
  saveJobsCache(jobs);
  return { ok: true, jobs: jobs.filter((job) => isOpenForApplicants(job)) };
}

// The saved open positions, shown while the fresh list loads.
function cachedPublicJobs() {
  return readJobsCache().filter((job) => isOpenForApplicants(job));
}

// Find one position by id: from the saved list, from Supabase, or from the full list; returns { ok, job }.
async function loadPublicJob(id) {
  const cached = readJobsCache().find((job) => String(job.id) === id);
  if (cached) return { ok: true, job: cached };
  if (usesSupabase()) {
    const res = await supabaseGet('id=eq.' + encodeURIComponent(id) + '&select=*');
    return { ok: res.ok, job: res.ok ? rows(res.data)[0] || null : null };
  }
  const res = await fetchJobs();
  if (!res.ok) return { ok: false, job: null };
  const jobs = rows(res.data);
  saveJobsCache(jobs);
  return { ok: true, job: jobs.find((job) => String(job.id) === id) || null };
}
