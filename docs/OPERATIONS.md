# Operations

## When something fails

| Situation | What the server does | What the user sees |
| --- | --- | --- |
| Not a PDF, or larger than 5 MB | Checks the file's first bytes and size before any AI call | A message to upload a PDF of at most 5 MB |
| Scanned, empty or damaged PDF | Stops when no text can be read. There is no OCR | A message that the file has no readable text |
| A PDF that is not a CV | The AI's `is_cv` answer stops autofill | "This file doesn't look like a CV" |
| Groq fails while reading a CV | Retries, then logs the error | The form still works by hand |
| Wrong or missing form values | Checked again on the server | The form asks for a correction |
| Closed or expired position | Refused before anything is saved | The position is no longer open |
| Same email, same position | Blocked by a unique index that ignores letter case; the new file is removed | "You have already applied" |
| Saving fails after the upload | Removes the uploaded file and logs the error | A message to try again |
| Scoring fails for one applicant | Retries, skips that applicant, and logs how many were not scored | The applicant stays "Not screened" for the next run |
| Two screenings at once | The second is refused. The running one renews its 15-minute lock before every applicant, and only that run can release it. If a run crashes, the lock ends by itself; if a slow run lost its lock, it stops before the next applicant | "Another screening is running" |
| An incomplete, impossible or malformed AI answer | Counts as a failure, never as a score. The checks: whole counts that fit together, one `met`, `partial` or `missing` for each `Must have:` line, counts that agree with those results, and a real reason | The applicant stays "Not screened", or keeps the earlier result |
| No new result within 8 minutes, or the connection drops | The run continues on the server if it can | "Not confirmed" or "connection lost", never a success |
| A position's title or requirements change after screening | The results stay, marked as outdated. No screening starts by itself | "(outdated)" next to the result; the next "Screen with AI" includes the applicant |
| A CV longer than 15,000 characters | Scores the first 15,000 and marks the result | A note for the applicant, and for HR |
| An applicant email fails | The stage stays saved and the error is logged | The new stage |
| Any workflow fails | `6-error-handler` saves the error and emails an alert, at most one per workflow per hour | |

If Supabase itself is down, the error handler cannot save or send its alert, because it checks the hourly limit there first.

## Screening pace

Groq's free tier allows about 8,000 tokens per minute and 200,000 per day for this model, and scoring one CV takes about 3,000. Workflow 4 therefore scores one applicant at a time with a 20-second pause, up to 10 per run. When the daily quota is used up, applicants stay "Not screened" until it refills. The accuracy check shares the same quota.

## What n8n keeps

Runs of `1-parse-cv` and `2-submit-application` are not kept in the run history, but their data and the uploaded file are not removed the moment the run ends. In n8n 2.35.7 with `EXECUTIONS_DATA_PRUNE` on (the default):

- The finished run is marked as deleted. Its deletion time is set back by `EXECUTIONS_DATA_HARD_DELETE_BUFFER` (1 hour by default), so that waiting time does not apply to runs that are never saved. It does apply to saved runs that n8n prunes later.
- The files and data are removed by the next clean-up pass. A pass is planned every `EXECUTIONS_DATA_PRUNE_HARD_DELETE_INTERVAL` minutes (15 by default) and removes up to 100 runs at a time.

This is a schedule, not a guarantee. The timer starts again when n8n restarts, nothing is removed while n8n is off, and a failed pass is tried again later. In a test copy with the default settings, 84 files were gone at a check 16 minutes after n8n started. Check the behaviour again after an n8n upgrade.

Backups of the n8n folder can also contain files that had not been removed yet.

## Accuracy check

Workflow 7 runs on the first day of every month. To run it after a scoring change, open it in n8n and press **Execute workflow**. It emails a report and saves every case in `eval_runs`, including `attempted`, `not_scored` and `generated_issues` (new generated CVs that were not usable, with the reason and the text). New generated CVs replace last month's; when none is usable, last month's are used again. A full run uses most of a free day's Groq quota.

## Keeping Supabase active

A GitHub Action reads one open position every 3 days, because Supabase pauses quiet free projects.
