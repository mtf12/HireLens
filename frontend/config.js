// Settings for the whole site. Change these values when deploying; nothing else needs editing.
window.CV_CONFIG = {
  // Base URL of the n8n webhooks. To run n8n locally: http://localhost:5678/webhook
  API_BASE: 'https://slush-dean-caddie.ngrok-free.dev/webhook',

  // Release version, added to every CSS and JS link. Change it on each release so browsers fetch the new files.
  VERSION: '2026.12.15.10',

  // Read the public positions straight from Supabase instead of n8n's /jobs (HR always uses n8n).
  USE_SUPABASE_JOBS: false,
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',

  // Optional error reporting: paste a Sentry DSN to turn it on.
  SENTRY_DSN: '',
};
