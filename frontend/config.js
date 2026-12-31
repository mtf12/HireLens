// Settings for the whole site. Change these values when deploying; nothing else needs editing.
window.CV_CONFIG = {
  // Base URL of the n8n webhooks. To run n8n locally: http://localhost:5678/webhook
  API_BASE: 'https://slush-dean-caddie.ngrok-free.dev/webhook',

  // Release version, added to every CSS and JS link. Change it on each release so browsers fetch the new files.
  VERSION: '2026.12.31.3',

  // Shows the public demo notices. It only changes texts: the limits of the demo are set on the n8n server (HIRELENS_MODE).
  DEMO: true,

  // Read the public positions straight from Supabase instead of n8n's /jobs (HR always uses n8n).
  USE_SUPABASE_JOBS: true,
  SUPABASE_URL: 'https://zbcukhcctliduxbvflce.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpiY3VraGNjdGxpZHV4YnZmbGNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1NjM0MDksImV4cCI6MjExMDEzOTQwOX0.PheiGePvcMy1TfpBSEQUbZ0HV9NDDFSQKqlRHf6ov1w',

  // Optional error reporting: paste a Sentry DSN to turn it on.
  SENTRY_DSN: '',
};
