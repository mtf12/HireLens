# Setup

You need Node.js 22, n8n 2.35 or newer in the 2.x line (the workflows were tested on 2.35.7), a Supabase project, a Groq API key, and a Gmail account if you want emails.

## 1. Database

Run these in the Supabase SQL editor, in this order. All of them except `schema.sql` are safe to run twice.

1. `database/schema.sql`: the main tables and the private `cvs` bucket
2. `database/migrations/2026-12-15-hr-pipeline.sql`: position details, applicant stages, public read of open positions
3. `database/migrations/2026-12-29-demo-safety.sql`: demo-only applicants, request limits, the screening lock, bucket limits
4. `database/migrations/2026-12-30-screening-state.sql`: outdated results, screening runs, the history of replaced results
5. `database/eval_cases.sql`: the fixed evaluation cases (only needed for workflow 7)

## 2. n8n settings

Copy [`n8n.env.example`](../n8n.env.example) to a private file such as `.env`, fill it in, and load it before starting n8n:

```bash
set -a; source .env; set +a; n8n start
```

| Setting | Meaning |
| --- | --- |
| `HIRELENS_SUPABASE_URL` | Your project address. Without it, requests fail; they never reach another project |
| `HIRELENS_MODE` | Only the exact value `private` saves applications and sends emails. Anything else, or nothing, is a demo |
| `HIRELENS_ALERT_EMAIL` | Receives error alerts and the accuracy report |
| `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` | Needed so workflows can read these settings |
| `N8N_FORMDATA_FILE_SIZE_MAX=5` | Refuses uploads over 5 MB before a workflow starts |

n8n's own Variables feature needs a paid licence, so the project uses environment variables. The trade-off: anyone who can edit workflows can read n8n's whole environment. Give editor access only to people you trust with it.

## 3. Import the workflows

```bash
n8n import:workflow --separate --input=workflows/
```

This keeps the workflow ids, so the calls to `0-score-cv` and the error workflow stay connected. If you import through the editor instead, select `0-score-cv` again in workflows 4 and 7, and `6-error-handler` in every workflow's settings.

## 4. Credentials

The files contain credential names and ids, not secrets. Create your own in n8n and select them on the nodes that ask:

| Credential | What to enter | Used by |
| --- | --- | --- |
| Supabase API | Host: the same address as `HIRELENS_SUPABASE_URL`. Secret: the service role key | 1 to 9 |
| Groq | Your API key | 0, 1, 7 |
| Header Auth | Name `x-hr-key`, value `username:password` with a long random password | 3, 4, 5, 8, 9 |
| Gmail OAuth2 | Your Gmail account | 6, 7, 9 |

Then publish all ten workflows.

## 5. Pages

The pages are plain HTML, CSS and JavaScript, with no build step.

**Change `frontend/config.js` first.** The values in this repository point to the live demo.

| Field | Meaning |
| --- | --- |
| `API_BASE` | Your webhooks, for example `http://localhost:5678/webhook` |
| `VERSION` | Added to CSS and JS links. Change it on every release so browsers load the new files |
| `DEMO` | Shows the demo notices. Set it to `false` on a private site. It changes texts only; n8n decides the mode |
| `USE_SUPABASE_JOBS` | `true` reads open positions straight from Supabase; `false` uses n8n |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Your project and its public anon key, never the service role key |
| `SENTRY_DSN` | Optional browser error reporting |

```bash
cd frontend && python3 -m http.server 8080
```

Open http://localhost:8080/index.html and http://localhost:8080/hr.html.

## 6. Demo applicants

In demo mode HR sees only applicants with `is_demo = true`. No applicant is marked by the migration. Mark only fictional ones:

```sql
update candidates set is_demo = true where email like '%@example.com';
```

Positions are read-only in demo mode, so add them in private mode or in Supabase.

## 7. Put it online

1. Publish n8n over HTTPS. The live demo uses a fixed ngrok domain: `ngrok http --url=your-name.ngrok-free.dev 5678`.
2. Start n8n with `WEBHOOK_URL=https://your-name.ngrok-free.dev/`.
3. Set `API_BASE` to `https://your-name.ngrok-free.dev/webhook`, and replace the ngrok address in the `connect-src` rule of `frontend/vercel.json`.
4. Import the repository into Vercel with **Root Directory** set to `frontend`.

## Updating an existing installation

Do it in this order, because the new HR page needs the new `/hr-jobs` endpoint:

1. Back up the n8n database and export the current workflows.
2. Run the new migrations and `eval_cases.sql`.
3. Mark the fictional applicants, if the installation is a demo.
4. Add the settings to n8n's environment and restart it.
5. Import the workflows, check their credentials, and publish them.
6. Deploy the pages.

Keep the time between steps 2 and 5 short: a result saved by the old workflows after the migration has no position text and shows as outdated.

`2026-12-30-screening-state.sql` can't know whether a position was edited before it ran. It takes the results already there as up to date, so screen those applicants again if you know of such an edit.

**To go back to the version before that migration**, reverse the order: deploy the older pages, import and publish the older workflows, then run `database/rollback/2026-12-30-screening-state.sql`. Applicants, current results and stages stay. The history of replaced results is deleted, so copy it first if you need it; the file shows how.
