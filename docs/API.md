# API

The webhooks the pages call. The base address is `API_BASE` in `frontend/config.js`.

| Method | Path | Who | Sends | Gets back |
| --- | --- | --- | --- | --- |
| GET | `/jobs` | Anyone | | Open positions. The pages hide those past their deadline, and applying to them is refused |
| POST | `/parse-cv` | Anyone | Form data with a PDF in `cv` | `is_cv` and the extracted fields |
| POST | `/submit-application` | Anyone | Form data: `cv`, `job_id`, `full_name`, `email`, `phone` and optional fields | `{"ok": true}`, plus `"demo": true` when nothing was saved |
| GET | `/hr-jobs` | HR | | All positions |
| POST | `/jobs` | HR | JSON `{title, requirements}` | The new position |
| POST | `/job-update` | HR | JSON `{job_id, …}` with the fields to change | `{"ok": true, "job": …}` |
| GET | `/candidates?job_id=…` | HR | | Applicants with their result |
| POST | `/screen` | HR | JSON `{job_id}` | `{"started": true, "total": 5}`; results arrive in `/candidates` one by one |
| POST | `/candidate-stage` | HR | JSON `{candidate_id, …}` with the fields to change | `{"ok": true, "candidate": …}` |
| GET | `/cv-link?path=…` | HR | | `{url}`, valid for 200 seconds |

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
