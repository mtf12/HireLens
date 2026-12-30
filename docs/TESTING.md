# Testing

## Unit tests

```bash
node --test
```

Needs Node 22 and no packages. GitHub Actions runs these on every push.

## Integration tests

```bash
node --test tests/integration/backend.js
node --test tests/integration/migration.js
```

Needs n8n installed globally through npm (tested on 2.35.7) and the Postgres programs `initdb` and `pg_ctl`. If Postgres is not on your `PATH`, set `PG_BIN` to its `bin` folder. Run them one after the other, because they share a port. The first takes about two minutes, the second a few seconds, and neither is part of GitHub Actions.

For each mode, demo and private, the test:

1. creates a temporary Postgres, runs `schema.sql`, the migrations and `eval_cases.sql`
2. starts a new n8n with its own folder and ports, and imports and publishes the ten workflow files
3. sends real requests to the webhooks and looks at the answers, the database, the stored files and the emails
4. stops everything and deletes the folder

It never touches your own n8n or Supabase.

`migration.js` needs no n8n run. It applies `2026-12-30-screening-state.sql` twice to a database with older results, checks that they did not change, then runs the rollback and checks that the tables are as before.

### What is not real in these tests

| Part | Replaced by |
| --- | --- |
| Groq | Fixed answers, so the tests check the workflow and not the model |
| Gmail | An inbox inside the test |
| Supabase REST and Storage | `tests/integration/supabase.js`, a small stand-in over the real Postgres |
| The 20-second pause between applicants | 2 seconds |

So a passing run does not prove that Groq, Gmail or the hosted Supabase behave the same. Workflow 7 is imported but not run. Check those on the deployed version.
