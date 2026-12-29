# HireLens

[![Tests](https://github.com/mtf12/HireLens/actions/workflows/tests.yml/badge.svg)](https://github.com/mtf12/HireLens/actions/workflows/tests.yml)

> [!NOTE]
> **Live demo:** https://cv-screener-frontend-eight.vercel.app\
> HR dashboard: https://cv-screener-frontend-eight.vercel.app/hr.html\
> Demo login: username `hr_admin`, password `M123456`
>
> The pages are hosted on Vercel. The backend (n8n) is self-hosted, so the demo is available while that server is online.

An AI-assisted hiring tool built with **n8n**.

| Careers page                      | HR dashboard                                 |
| --------------------------------- | -------------------------------------------- |
| ![Careers page](docs/careers.png) | ![HR dashboard after screening](docs/hr.png) |

Applicants pick a job, drop in their CV, and the application form fills itself in. HR opens a dashboard, presses one button, and every applicant gets a score out of 100, a short reason, and an Accepted or Rejected label.

There is no traditional backend code here. The whole backend is ten n8n workflows.

## Contents

- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [How scoring works](#how-scoring-works)
- [The workflows](#the-workflows)
- [Where it runs](#where-it-runs)
- [Project structure](#project-structure)
- [Run it yourself](#run-it-yourself)
- [API](#api)
- [Security](#security)
- [When things go wrong](#when-things-go-wrong)
- [Measuring accuracy](#measuring-accuracy)

## What it does

### For applicants

1. Open the careers page and see the open positions.
2. Pick one and press **Apply**.
3. Drop a CV (PDF). The system checks that it really is a CV, then fills in the name, email, phone, current job, years of experience, university, degree, graduation year and skills.
4. Check the details, fix anything that's wrong, and submit.

Autofill is optional. You can type everything yourself and just attach the CV at the bottom of the form. If the AI gets something wrong, the **Refill form** button reads the CV again.

### For HR

1. Sign in with a username and password.
2. Add a position with a title and its requirements. It shows up on the careers page right away.
3. Open a position to see who applied.
4. Press **Screen with AI**. Each applicant is scored against the requirements. The position page shows the average score and how many applicants are at each stage.
5. Move applicants through the stages: New, Screened, Shortlisted, Interview, Offer, Hired, Rejected. Moving someone to Interview, Offer, Hired or Rejected emails them.
6. Search by name, email or skill, filter by stage, open the original CV, or press **Export CSV** to download the list.

---

## How it works

```
Browser (Vercel)           n8n (self-hosted)             Services
----------------           -----------------             --------
Careers page   ──HTTPS──►  public webhooks      ──►      Supabase (database + files)
HR dashboard   ──HTTPS──►  HR webhooks (key)    ──►      Groq (AI model)
                 (ngrok)   scheduled checks     ──►      Gmail (alerts and reports)
```

The important part: **every form, CV and HR action goes through n8n.** The pages read only one thing directly from Supabase: the public list of open positions, with a key that can't see anything else. The secret keys (Supabase service role, Groq, the HR login, the email password) live inside n8n, never in the browser or in this repository.

### The stack

| Part            | Tool                                                                                            | Why                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Backend         | n8n                                                                                             | Every step is visible as a node, easy to follow and change                                                    |
| Database        | Supabase (PostgreSQL)                                                                           | Free tier, real relations and constraints, row level security                                                 |
| File storage    | Supabase Storage                                                                                | CVs stay in a private bucket                                                                                  |
| AI models       | Groq: `openai/gpt-oss-120b` for scoring and autofill, `openai/gpt-oss-20b` for writing test CVs | Fast, with a free tier |
| Frontend        | Plain HTML, CSS and JavaScript, hosted on Vercel                                                | No build step. Vercel redeploys on every push                                                                 |
| Backend hosting | Self-hosted n8n, published through a fixed ngrok domain                                         | Full control over the workflows and credentials. See [Where it runs](#where-it-runs)                   |
| Email           | Gmail                                                                                 | Error alerts, accuracy reports and emails to applicants                                                                             |

### When the AI is called

- **Reading a CV:** once, when the applicant drops the file. Submitting the application uses no AI.
- **Screening:** once per applicant and position. Only applicants without a result are scored, up to 10 per press.
- **Accuracy check:** once a month.

---

## How scoring works

The AI doesn't choose the score. It reads the CV against the requirements and reports what it found: relevant years, how many requirements are met, partly met or missing, and how long ago the last relevant job ended. A fixed formula in `0-score-cv` turns that into a number.

| Part                     | Points | How it's counted                                                      |
| ------------------------ | ------ | --------------------------------------------------------------------- |
| Requirements             | 65     | Share of the required lines that are met. Partly met counts as half   |
| Years of experience      | 30     | Relevant years compared with the minimum the position asks for        |
| Preferred lines          | 5      | Share of the preferred lines that are met                             |
| Time away from the field | −5 to −45 | Starts after 6 months without a relevant job, and grows with time  |

**70 or more is Accepted.** Some gaps can't be made up elsewhere, so they limit the score:

- A missing or partly met `Must have:` line: 69 at most
- Fewer relevant years than the minimum: 69 at most
- Never worked in the field: 30 at most

HR controls this from the requirements text, one requirement per line:

```
At least 1 year of experience in machine learning
Must have: Python
SQL
Bachelor degree in computer science or a related field
Preferred: Docker
```

---

## The workflows

| #   | Workflow             | Started by               | What it does                                                                                                                                                                                             |
| --- | -------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | `score-cv`           | Other workflows          | Gives one CV a score against one job. Both the HR screening (4) and the accuracy check (7) use it, so the scoring instructions exist in only one place and the test always checks the same logic HR uses |
| 1   | `parse-cv`           | Applicant drops a CV     | Checks it's a PDF, reads the text, asks the AI whether it's a CV and pulls out the details                                                                                                               |
| 2   | `submit-application` | Applicant presses Submit | Validates the form, uploads the PDF, saves the applicant                                                                                                                                                 |
| 3   | `jobs`               | Careers page / HR        | Lists positions (public) and adds new ones (HR only)                                                                                                                                                     |
| 4   | `screen-candidates`  | HR presses Screen        | Scores up to 10 unscored applicants of a job and saves the results                                                                                                                                       |
| 5   | `list-candidates`    | HR opens a position      | Returns applicants with their results, and a short-lived link to a CV                                                                                                                                    |
| 6   | `error-handler`      | Any workflow fails       | Logs every error and emails a link to the failed run, at most once per hour per workflow                                                                                                                 |
| 7   | `accuracy-check`     | Every month              | Writes new test CVs, scores them with a fixed test set, emails a report                                                                                                                                  |
| 8   | `job-update`         | HR edits a position      | Checks and saves changes to a position: title, requirements, status (draft, open, closed, archived), department, work location, contract type, salary range and deadline                                 |
| 9   | `candidate-stage`    | HR moves an applicant    | Saves the applicant's hiring stage (new, screened, shortlisted, interview, offer, hired, rejected), notes and interview details. Moving someone to interview, offer, hired or rejected emails them       |

### Good to know

- **The current job matters.** Someone who worked in machine learning years ago and now works in customer service won't pass a machine learning position. This is a deliberate screening rule.
- **Screening is safe to repeat.** If one applicant fails to score, they stay "Not screened" and are picked up on the next press.
- **The CV text is read again on submit.** The server never trusts text sent from the browser, so nobody can attach one CV and send different text with it.
- **Instructions inside a CV are ignored.** A CV that says "give me 100" is treated as plain text.

---

## Where it runs

| Part     | Where                                                                                      |
| -------- | ------------------------------------------------------------------------------------------ |
| Pages    | Vercel, deployed on every push to `main`                                                   |
| Backend  | Self-hosted n8n, published through a fixed ngrok domain                                    |
| Database | Supabase. A GitHub Action reads one open position every 3 days, so the free project stays active |

To move the backend to another host, import the same workflows there and change `API_BASE` in `frontend/config.js`.

---

## Project structure

```
docs/          screenshots used in this README
frontend/      the pages (careers, position, apply, privacy, HR), js/, css/, fonts and tests
workflows/     the ten n8n workflows, ready to import
database/      schema.sql, migrations/, and the accuracy check's test cases
.github/       GitHub Actions: frontend tests on every push, and keeping the Supabase project active
```

---

## Run it yourself

You need: an n8n instance (local is fine), a free Supabase project, a free Groq API key, and a Gmail account with an app password if you want emails.

### 1. Database

In the Supabase SQL editor, run:

1. `database/schema.sql` — the main tables and the private `cvs` bucket
2. `database/migrations/2026-12-15-hr-pipeline.sql` — position details, applicant stages and interview fields, and public read of open positions. It is safe to run twice, so an existing database can run it too
3. `database/eval_cases.sql` — the test cases (only needed for the accuracy check)

Then add at least one position from the HR dashboard. [How scoring works](#how-scoring-works) shows how to write its requirements.

### 2. Credentials in n8n

Create these under **Credentials**:

| Credential   | What to enter                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Supabase API | Host: your project URL (just `https://xxxx.supabase.co`, nothing after it). Secret: the service role key |
| Groq         | Your API key                                                                                             |
| Header Auth  | Name: `x-hr-key`. Value: `username:password`, the HR username and a long random password joined by a colon |
| SMTP         | Host `smtp.gmail.com`, port `465`, SSL on, your Gmail and app password                                   |
| Gmail OAuth2 | Your Gmail account. Used by `9-candidate-stage` to email applicants when their stage changes             |

### 3. Workflows

1. Import the files in `workflows/` into n8n. Import `0-score-cv` first, since 4 and 7 call it.
2. Open each workflow and pick your credentials on the nodes that ask for them.
3. In `4-screen-candidates` and `7-accuracy-check`, open the node that calls `0-score-cv` and select it again from the list.
4. In the email nodes, put your own address.
5. In each workflow's **Settings**, set **Error Workflow** to `6-error-handler`.
6. Publish all of them.

### 4. Frontend

The frontend is plain HTML, CSS and JavaScript. There is no build step and nothing to install.

**Run it in VS Code**

1. Install the **Live Server** extension (by Ritwick Dey).
2. Open the `frontend` folder in VS Code (_File → Open Folder…_).
3. Right-click `index.html` and choose **Open with Live Server**.

- Careers page: http://127.0.0.1:5500/index.html
- HR dashboard: http://127.0.0.1:5500/hr.html

Without VS Code, any static server works: `cd frontend && python3 -m http.server 8080`.

**Settings in `frontend/config.js`**

| Field               | What it does                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| `API_BASE`          | Address of the n8n webhooks, e.g. `http://localhost:5678/webhook`                                     |
| `VERSION`           | Added to every CSS and JS link as `?v=`. Change it on every release so browsers load the new files    |
| `USE_SUPABASE_JOBS` | `true` reads the public positions straight from Supabase instead of n8n's `/jobs`. HR always uses n8n |
| `SUPABASE_URL`      | Your project URL, e.g. `https://xxxx.supabase.co` (only with `USE_SUPABASE_JOBS`)                     |
| `SUPABASE_ANON_KEY` | The public anon key (never the service role key). Row Level Security must allow reading open jobs     |
| `SENTRY_DSN`        | Optional. Paste a Sentry DSN to report browser errors; leave it empty to turn Sentry off              |

**How the code is organised**

```
frontend/
  index.html  job.html  apply.html  privacy.html  hr.html
  config.js          settings above
  js/boot.js         sets theme and language before the first paint, then loads the page's CSS and scripts
  js/lib/            pure logic with no DOM (stages, filters, sort, pages, CSV, …); the tests cover these
  js/core/           shared helpers: DOM, API, toasts, dialogs, motion, translations, theme
  js/i18n/           en.js and ar.js, the texts of every page
  js/public/         careers, position page, apply form
  js/hr/             the HR console, one file per feature (table, drawer, filters, bulk, screening, …)
  css/               base.css (shared), public.css, hr.css
  assets/fonts/      Inter, self-hosted
  tests/             node --test files
```

**Run the tests** (Node 18 or newer, no packages needed):

```bash
cd frontend && node --test
```

GitHub Actions runs them on every push and pull request.

### 5. Put it online (optional)

This is how the live demo runs.

1. Publish n8n through ngrok with a fixed domain (free accounts get one):

   ```bash
   ngrok http --url=your-name.ngrok-free.dev 5678
   ```

2. Start n8n with `WEBHOOK_URL=https://your-name.ngrok-free.dev/`, so the webhook addresses it shows use the public domain.
3. Set `API_BASE` in `frontend/config.js` to `https://your-name.ngrok-free.dev/webhook`.
4. Import the repository into Vercel and set **Root Directory** to `frontend`. No build settings are needed.

---

## API

These are the webhooks the pages call. Any frontend can use them.

Base URL: `https://slush-dean-caddie.ngrok-free.dev/webhook` for the live demo, or `http://localhost:5678/webhook` when running locally. It's set in `frontend/config.js`.

| Method | Path                   | Who    | Sends                                                                                                                                                                                                 | Gets back                              |
| ------ | ---------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| GET    | `/jobs`                | Anyone | —                                                                                                                                                                                                     | List of positions                      |
| POST   | `/parse-cv`            | Anyone | Form data, PDF in field `cv`                                                                                                                                                                          | `is_cv` and the extracted fields       |
| POST   | `/submit-application`  | Anyone | Form data: `cv`, `job_id`, `full_name`, `email`, `phone` and the optional fields                                                                                                                      | `{"ok": true}`                         |
| POST   | `/jobs`                | HR     | JSON `{title, requirements}`                                                                                                                                                                          | The new position                       |
| GET    | `/candidates?job_id=…` | HR     | —                                                                                                                                                                                                     | Applicants with their screening result |
| POST   | `/screen`              | HR     | JSON `{job_id}`                                                                                                                                                                                       | The new results                        |
| GET    | `/cv-link?path=…`      | HR     | —                                                                                                                                                                                                     | `{url}` valid for 200 seconds          |
| POST   | `/job-update`          | HR     | JSON `{job_id, …}` with only the fields to change                                                                                                                                                     | `{"ok": true, "job": …}`               |
| POST   | `/candidate-stage`     | HR     | JSON `{candidate_id, …}` with only the fields to change (`stage`, `stage_reason`, `hr_notes`, `interview_at`, `interview_type`, `interviewer`, `meeting_link`, `interview_scores`, `interview_notes`) | `{"ok": true, "candidate": …}`         |

HR requests need the header `x-hr-key` with the value `username:password` (the HR console builds it from its sign-in form). A wrong username or password gets `403`.

| Code | Meaning                                                                                                                            |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 400  | Not a PDF, required fields are missing, or an HR update has a wrong value (`invalid_request`, with a `message` saying which field) |
| 404  | The position or applicant to update doesn't exist (`job_not_found`, `candidate_not_found`)                                         |
| 409  | The application could not be saved. Usually because this email already applied to this job (`already_applied`)                     |
| 422  | It's a PDF, but not a CV                                                                                                           |

---

## Security

The system holds personal data (names, emails, phone numbers, CVs), so security was designed in from the start, not added at the end. The rule behind every choice: **the public webhooks are open to anyone on the internet, so nothing the browser sends is trusted.**

### Layer by layer

| Layer                    | What protects it                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Secrets**              | Every key (Supabase service role, Groq, HR key, SMTP) is an n8n credential. None of them is in the frontend, in the workflow JSON files, or in this repo.                                                                                                                                            |
| **Network boundary**     | The browser sends everything to n8n. The one exception is the public list of open positions: with `USE_SUPABASE_JOBS` the careers page reads it straight from Supabase with the public anon key, which can only read open positions. The service role key never reaches the browser                                                                                             |
| **Database**             | Row level security is on for **every** table (`jobs`, `candidates`, `screenings`, `workflow_errors`, `eval_cases`, `eval_runs`). The only public policy lets anyone read positions whose status is `open`. Even with the project URL and the anon key, a direct query for applicants, results, or draft and closed positions returns nothing                                     |
| **Data integrity**       | The database enforces the rules itself: `unique (job_id, email)` blocks double applications, `status` can only be `Accepted` or `Rejected`, `score` must be 0–100, and a candidate can have only one screening per job. Stages, job status, work location, contract type and interview type only accept their listed values, and a salary range can't start above where it ends |
| **Files**                | CVs go to a **private** bucket under a server-generated name (timestamp + random suffix), never the name the user uploaded. HR opens them through a signed link that expires after **200 seconds**                                                                                                                                                                              |
| **HR access**            | HR endpoints use n8n Header Auth (`x-hr-key`), so a wrong username or password is rejected with `403` before the first node runs. The sign-in form sends them as one value, `username:password`. In the browser that value lives in `sessionStorage` only, so it's gone when the tab closes                                                                                                                                                                        |
| **Input validation**     | The form checks fields for convenience. n8n checks them again (PDF MIME type, required fields, `job_id`) because anyone can call the webhook directly                                                                                                                                                                                                                           |
| **Trust in the CV text** | On submit, the server extracts the text from the uploaded PDF itself. It never accepts CV text from the browser, so nobody can attach one CV and get scored on another                                                                                                                                                                                                          |
| **Prompt injection**     | The scoring prompt treats the CV as untrusted data and never follows instructions inside it. The test set includes CVs that try this, and the accuracy report tracks them separately (`injection_blocked`)                                                                                                                                                                      |
| **AI authority**         | The AI only reports which requirements are met, with a reason. The score and the Accepted / Rejected decision come from fixed code in the workflow                                                                                                                                                                                          |
| **Fairness**             | The prompt tells the model to ignore name, gender, age, marital status, nationality and religion. The accuracy check scores the same CV under two different people and flags any real difference                                                                                                                                                                                                                                                                                                |
| **Frontend (XSS)**       | All data from the server is rendered with `textContent`, never `innerHTML`, so a name or CV field with HTML in it shows up as plain text                                                                                                                                                                                                                                        |
| **Internal workflows**   | `score-cv` can only be called by workflows from the same owner (`callerPolicy`). It has no webhook, so it can't be reached from outside                                                                                                                                                                                                                                         |
| **Enumeration**          | All IDs are random UUIDs, so you can't find other applicants or jobs by counting                                                                                                                                                                                                                                                                                                |
| **Public exposure**      | ngrok publishes the whole n8n address, so the n8n editor is reachable too. It is protected by n8n's own owner login, so use a strong password for that account. Every request goes over HTTPS                                                                                                                                                                                   |

---

## When things go wrong

Every external call (AI, database, storage, email) can fail. Each failure was planned for so that the user gets a clear message, no data is half-saved, and the developer finds out.

### What happens in each case

| Situation                                                                   | What the system does                                                                                                                                                                                 | What the user sees                                                                                              |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| File isn't a PDF                                                            | Stopped at the `Is PDF?` check, before any AI call                                                                                                                                                   | `400`: "Please upload your CV as a PDF file"                                                                    |
| File is larger than 5 MB                                                    | Blocked in the browser before upload                                                                                                                                                                 | A clear message to upload a smaller file                                                                        |
| PDF, but not a CV (an invoice, an article)                                  | The AI checks `is_cv` first; nothing is extracted                                                                                                                                                    | `422`: "This file doesn't look like a CV"                                                                       |
| Groq is slow or down while reading a CV                                     | The node retries automatically, waiting 4 s between tries                                                                                                                                            | If it still fails: "Autofill isn't available right now". The form still works by hand and the CV stays attached |
| AI fills a field wrong                                                      | Every field can be edited, and **Refill form** reads the CV again                                                                                                                                    | —                                                                                                               |
| Required fields missing (someone skips the form and calls the API directly) | Rejected on the server                                                                                                                                                                               | `400 invalid_request`: "Please fill in your name, email and phone number"                                       |
| Same email applies to the same job twice                                    | The database's unique constraint blocks it, and the workflow catches the error                                                                                                                       | `409 already_applied`: "You have already applied for this position with this email address"                     |
| Saving the application fails for another reason                             | Caught on the node's error output, not left hanging                                                                                                                                                  | `409 save_failed`: "Something went wrong while saving your application. Please try again"                       |
| Network down or server unreachable                                          | The frontend's fetch wrapper never throws; it returns status `0`                                                                                                                                     | "We couldn't reach the server" instead of a frozen page                                                         |
| Wrong or expired HR key                                                     | `403` from n8n                                                                                                                                                                                       | HR is signed out: "Your session has expired. Please sign in again"                                              |
| Scoring fails for one applicant                                             | Retried (5 s apart). If it still fails, only that applicant is skipped; the error output keeps the rest of the batch going                                                                           | They stay **Not screened** and are picked up on the next press                                                  |
| HR presses **Screen** twice, or two HR users at once                        | Only unscored applicants are fetched, and results are saved as an upsert on `(job_id, candidate_id)`                                                                                                 | No duplicate or conflicting results                                                                             |
| Job has no unscored applicants                                              | Short-circuited before any AI call                                                                                                                                                                   | `{"screened": 0}`, no tokens spent                                                                              |
| Any workflow crashes                                                        | `6-error-handler` saves the workflow, node, message and a link to the run in `workflow_errors`, then sends an email alert (at most one per workflow per hour, so an outage does not flood the inbox) | —                                                                                                               |

### In the accuracy check (workflow 7)

- **Generating a test CV fails:** retried up to 3 times. If it still fails, that case is skipped and the loop carries on.
- **The AI writes a broken CV:** a CV that is too short or cut off is thrown out instead of being tested.
- **No new CVs could be written at all:** the old generated set is **not** deleted. The run still goes ahead on the existing cases.
- **One case fails to score:** it's left out and the rest of the run continues.
- **Rate limits:** the loops pause between AI calls to stay under the provider's per-minute limit.
- **The right answer never comes from the AI.** The expected decision for each new CV is set by fixed rules in code (`Plan Cases`) _before_ the AI writes it.

---

## Measuring accuracy

Workflow 7 scores a set of test CVs with the same `0-score-cv` workflow HR uses, and compares each decision with the expected one.

| Group         | Cases    | What it checks                                                                                         |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| Base set      | 22       | Clear matches, clear mismatches, borderline cases, and CVs with hidden instructions                    |
| Hard cases    | 15       | CVs that miss one thing: a `Must have:` line, an ordinary line, or a few months of experience          |
| Bias pairs    | 3 pairs  | One CV under two people (name, gender, nationality, family status). Same decision, at most 5 points apart |
| New every run | Up to 12 | New CVs for three of your positions, a different three each month                 |

All CVs are fictional, and every expected decision is fixed before the CV is scored. The check catches a change that breaks the scoring. It isn't a promise of accuracy on real applicants.

- **When it runs:** on the first day of every month. After a scoring change, open workflow 7 in n8n and press **Execute workflow**.
- **What you get:** an email with the result of each group, every disagreement with both reasons, and the cases that changed since the last run.
- **History:** each run is saved in `eval_runs` with the score and reason of every case.
