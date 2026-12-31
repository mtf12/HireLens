# API

The webhooks the pages call. The base address is `API_BASE` in `frontend/config.js`.

| Method | Path | Who | Sends | Gets back |
| --- | --- | --- | --- | --- |
| GET | `/jobs` | Anyone | | Open positions. The pages hide those past their deadline, and applying to them is refused |
| POST | `/parse-cv` | Anyone | Form data with a PDF in `cv` | `is_cv`, the extracted fields, and `cv_truncated` |
| POST | `/submit-application` | Anyone | Form data: `cv`, `job_id`, `full_name`, `email`, `phone` and optional fields | `{"ok": true}`, plus `"demo": true` when nothing was saved |
| GET | `/hr-jobs` | HR | | All positions |
| POST | `/jobs` | HR | JSON `{title, requirements}` | The new position |
| POST | `/job-update` | HR | JSON `{job_id, …}` with the fields to change | `{"ok": true, "job": …}` |
| GET | `/candidates?job_id=…` | HR | | Applicants with their result |
| POST | `/screen` | HR | JSON `{job_id}`, plus `candidate_id` to screen one applicant again | `{"started": true, "total": 5, "run": "…"}`; results arrive in `/candidates` one by one |
| POST | `/candidate-stage` | HR | JSON `{candidate_id, …}` with the fields to change | `{"ok": true, "candidate": …}` |
| GET | `/cv-link?path=…` | HR | | `{url}`, valid for 200 seconds |

Application deadlines use Dubai time (Asia/Dubai), including the entire closing day.

Interviews in `/candidate-stage`:

- `interview_at` is a date and time with its time zone, such as `2027-01-15T10:00:00+04:00`.
- A new time must be in the future, with or without `stage`. The time already saved is accepted, so the other details of a past interview can be corrected.
- In private mode, moving an applicant to `interview` requires `interview_at` and `interview_type` (`hr` or `technical`). An omitted meeting link or interviewer is cleared, so an old one is never reused.
- An applicant already in `interview` keeps every field that is not sent, and gets no new invitation.
- The public demo accepts the move without details and never sends invitations.

Schedule interviews individually.

Each applicant in `/candidates` has a `screenings` list with one result, or none:

| Field | Meaning |
| --- | --- |
| `status`, `score`, `reason` | The AI result |
| `run_id` | The screening that saved it. It equals `run` from `/screen`, so a run is complete when `total` applicants have its id |
| `outdated` | `true` when the position's title or requirements changed after this result |
| `cv_truncated` | `true` when the CV has text after its first 15,000 characters, which the AI did not read |

`started` means only that the screening began. An applicant who fails to score keeps the earlier result, if any, with its old `run_id`.

HR requests need the header `x-hr-key: username:password`.

| Code | Errors |
| --- | --- |
| 400 | `not_pdf`, `file_too_large`, `invalid_request`, `save_failed` on an HR update |
| 403 | Wrong HR username or password |
| 404 | `job_not_open`, `job_not_found`, `candidate_not_found`, `cv_not_found` |
| 409 | `already_applied`, `save_failed`, `screening_busy`, `demo_read_only` |
| 413 | The upload is over n8n's limit |
| 422 | The PDF is not a CV, or has no readable text (`no_text`) |
| 429 | `too_many_requests` |

n8n answers `200` with an empty body when a workflow stops with an unexpected error. The pages treat that as a failure.

## Request limits

| Request | Per client per hour | Everyone per day |
| --- | --- | --- |
| `/parse-cv` | 10 | 60 |
| `/submit-application` | 10 | 100 |
| `/screen` | 10 | 40 |

Clients are told apart by the address the proxy reports, stored only as a hash. Someone with many addresses can get past the first limit, not the second.
