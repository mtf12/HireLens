# HireLens

**Live demo** · [Careers page](https://cv-screener-frontend-eight.vercel.app) · [HR console](https://cv-screener-frontend-eight.vercel.app/hr.html)

[![Tests](https://github.com/mtf12/HireLens/actions/workflows/tests.yml/badge.svg)](https://github.com/mtf12/HireLens/actions/workflows/tests.yml)

HireLens is an AI-assisted recruitment system. Applicants upload a CV and the application form fills itself in. HR screens applicants against a position's requirements and sees a score out of 100 with a short reason.

The AI reads the CV; fixed code calculates the score. The backend is ten n8n workflows, and the interface works in English and Arabic.

This is a portfolio project with fictional data, not a commercial product.

| Try it | |
| --- | --- |
| Careers page | https://cv-screener-frontend-eight.vercel.app |
| HR console | https://cv-screener-frontend-eight.vercel.app/hr.html |
| Public demo login | Enter the example username and password shown in the [HR sign-in fields](https://cv-screener-frontend-eight.vercel.app/hr.html). |

| Careers page | HR console |
| --- | --- |
| ![Careers page](docs/careers.png) | ![HR console after screening](docs/hr.png) |

## What the public demo does

- **Please don't upload a real CV.** Press **Use a sample CV** on the application page instead.
- An uploaded CV is sent to the n8n server and to Groq to fill in the form. An application is checked, then discarded: it never reaches the database or the HR console.
- Every visitor shares the same HR login and sees the same fictional applicants. They can move applicants between stages, but positions are read-only and typed notes are dropped.
- The demo sends no email to applicants.
- Uploads and screening have hourly and daily limits.
- The backend runs on a self-hosted machine, so the demo is offline when that machine is.

The n8n server enforces these rules. Changing the frontend settings does not lift them.

## Architecture

```mermaid
flowchart LR
  A[Applicant pages<br>Vercel] -->|HTTPS| N[n8n<br>ten workflows]
  H[HR console<br>Vercel] -->|HTTPS + HR key| N
  A -->|open positions only<br>public anon key| S[(Supabase<br>Postgres + private files)]
  N -->|service role key| S
  N --> G[Groq<br>gpt-oss-120b]
  N --> M[Gmail<br>private mode, alerts, reports]
```

| # | Workflow | What it does |
| --- | --- | --- |
| 0 | `score-cv` | Scores one CV against one position. Workflows 4 and 7 both call it |
| 1 | `parse-cv` | Checks the PDF and extracts the form fields |
| 2 | `submit-application` | Validates and saves an application (private mode) |
| 3 | `jobs` | Lists and adds positions |
| 4 | `screen-candidates` | Scores up to 10 applicants without an up-to-date result, one at a time |
| 5 | `list-candidates` | Returns applicants and short-lived CV links |
| 6 | `error-handler` | Logs failures and sends limited alerts |
| 7 | `accuracy-check` | Runs the evaluation every month |
| 8 | `job-update` | Edits a position |
| 9 | `candidate-stage` | Moves an applicant and emails them (private mode) |

### Choices and trade-offs

| Choice | Why | Cost |
| --- | --- | --- |
| n8n as the backend | Every step is visible and easy to change | Logic lives in JSON exports, so the tests load the code out of them |
| Model extracts, code scores | The same findings always give the same score, and the rules can be tested | A wrong reading by the model still gives a wrong score |
| Supabase | Constraints, row level security and private files in one service | One more hosted dependency |
| Plain HTML, CSS and JavaScript | No build step and no packages | More code by hand than with a framework |
| Groq free tier | Fast and free | Screening is slow on purpose, and a daily quota limits it |
| Settings in environment variables | Works without a paid n8n licence | Workflow editors can read n8n's environment |

## How scoring works

The model reports the relevant years, which requirements are met, partly met or missing, and how long ago the last relevant job ended. The code in `0-score-cv` calculates the rest.

| Part | Points |
| --- | --- |
| Required lines met (partly met counts as half) | 65 |
| Relevant years compared with the minimum | 30 |
| Preferred lines met | 5 |
| More than 6 months away from the field | −5 to −45 |

**70 or more is Accepted.** Three gaps limit the score whatever else the CV has:

- a missing or partly met `Must have:` line: 69 at most
- fewer relevant years than the minimum: 69 at most
- never worked in the field: 30 at most

HR controls this through the requirements, one per line:

```
At least 1 year of experience in machine learning
Must have: Python
SQL
Preferred: Docker
```

An AI answer that contradicts itself, such as more requirements met than there are, is refused before any score is calculated. The applicant then stays without a new result.

The label is a suggestion for sorting applicants. Moving someone to another stage is always a person's action.

**When a position changes:** each result is saved with the title and requirements it was based on. If HR edits either one, the result is marked "outdated" and stops suggesting a stage. Its score remains visible for reference but is excluded from the average, score ranges and ranking. The next **Screen with AI** includes those applicants. Nothing is screened again by itself, the stage HR chose stays, and a replaced result is kept in `screening_history`.

## Evaluation

Workflow 7 scores fictional CVs with the same `0-score-cv` workflow HR uses and compares each decision with an expected one. The expected decision is always set before scoring, by written rules, and never by a model.

| Group | Cases | What it checks |
| --- | --- | --- |
| Base | 22 | Clear matches, clear mismatches, borderline CVs, two injection attempts |
| Hard | 19 | One missing `Must have:` line, a few months too little experience, overlapping jobs, two injection attempts |
| Bias pairs | 6 CVs, 3 pairs | The same CV under two people: same decision, at most 5 points apart |
| Generated | 12 | CVs written by another model for profiles chosen by code, new every month |

The report keeps three numbers apart: how many cases were attempted, how many got a score, and how many scored cases got the expected decision. A case that fails to score is listed, never dropped.

Fixed and generated cases are reported separately, because nobody has checked that a generated CV fits its plan. Code sets aside the ones that clearly break it, for example by naming a skill they had to leave out, and the report lists each with its reason. Passing these checks is not proof that a CV fits.

All cases are synthetic and small in number. They show whether the scoring follows its own rules, not how well it would judge real applicants.

## Security and privacy

- **Keys:** the Supabase service role key, the Groq key and the Gmail login are n8n credentials and are not in this repository. Two values here are public on purpose: the demo login above and the Supabase anon key, which can read only open positions.
- **Database:** row level security is on for every table. The anon key gets no applicants, results or closed positions.
- **Files:** CVs go to a private bucket under server-made names. HR opens them through links that expire after 200 seconds, and only for applicants they are allowed to see.
- **Input:** n8n checks every request again: PDF signature, size, field formats, open position and request limits. CV text is always read from the uploaded file, never taken from the browser.
- **Prompt injection:** the prompt treats the CV as untrusted text, and the score comes from code. This lowers the risk; it does not remove it. A CV that misleads the model about facts can still change a score.
- **Bias:** the prompt tells the model to ignore name, gender, age, marital status, nationality and religion. Three test pairs check this, which is too few to prove the system is fair.
- **Shared login:** HR uses one username and password, with no separate accounts or roles.

## Run it yourself

The full steps are in [docs/SETUP.md](docs/SETUP.md). In short:

1. Run the files in `database/` in Supabase.
2. Copy `n8n.env.example`, fill it in, and start n8n with it.
3. Run `n8n import:workflow --separate --input=workflows/`, add your credentials, and publish.
4. Point `frontend/config.js` to your n8n and Supabase, then serve `frontend/`.

The workflows contain no project address. Without your own, they fail instead of contacting the live demo. The values in `frontend/config.js` do point to the live demo until you change them.

## Tests

```bash
node --test
```

This needs Node 22 and no packages. It covers the page logic, the scoring formula, request checks, demo mode, the evaluation report, and every workflow file: connections, references and hardcoded values. GitHub Actions runs it on every push. These tests do not call n8n, Supabase or Groq.

A second set runs the real workflows in a private n8n with a real Postgres, from application to CV link, in demo and private mode. It needs no keys and sends nothing outside the computer. See [docs/TESTING.md](docs/TESTING.md).

## Known limitations

- PDF only, with no OCR. Scanned CVs are refused.
- The AI reads the first 15,000 characters of a CV. A longer one is still scored, and both the applicant and HR are told that only part of it was read.
- The model can misread a CV, and the same CV can get a slightly different score on another run.
- Screening is limited to 10 applicants per run by the free AI quota.
- When one applicant fails to score, the HR page says so only after waiting 8 minutes, and as "not confirmed". The reason is in the n8n error log.
- The backend is one self-hosted n8n behind a tunnel, with no failover. The n8n sign-in page is reachable from the internet and relies on its own password.
- Request limits rely on the address the proxy reports and don't stop a distributed attack.
- There is no automatic deletion of old applications in private mode.
- If Supabase is down, no error alert is sent.

## Project layout

```
frontend/    pages, styles, scripts and their tests
workflows/   the ten n8n workflows
database/    schema, migrations, rollback and evaluation cases
tests/       tests for the workflows and evaluation
docs/        setup, testing, API, operations, screenshots
```

More: [setup](docs/SETUP.md) · [testing](docs/TESTING.md) · [API](docs/API.md) · [operations](docs/OPERATIONS.md) · [license](LICENSE)
