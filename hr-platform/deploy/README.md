# Separate instances (client trials)

A client instance is a full, separate copy of ScoReviewHR on Cloudflare: its own database, Workers, file bucket, sign-in store, queues and secrets. It is deployed from this repository by the **Deploy client instance** GitHub Action (`.github/workflows/deploy-instance.yml`), which runs `scripts/client-instance/cli.mjs`.

The first instance is `wami` (`deploy/instances/wami.json`): frontend at `wami.bscscoreview.com` (Pages project `wami`), API at `wami-api.bscscoreview.com`.

## What an instance owns

| Piece | Name for `wami` |
| --- | --- |
| Database | its own Neon project (connection string in the `DATABASE_URL` secret) |
| Hyperdrive | `hr-db-wami` |
| API Worker | `hr-api-wami`, custom domain `wami-api.bscscoreview.com` |
| Jobs Worker | `hr-jobs-wami`, with the 4 scheduled jobs and the review workflow `performance-review-workflow-wami` |
| Queues | `hr-jobs-queue-wami`, dead-letter `hr-jobs-dlq-wami` |
| KV namespace | `hr-sessions-wami` |
| R2 bucket | `scoreview-docs-wami` |
| Frontend | Pages project `wami`, built with `NEXT_PUBLIC_API_URL=https://wami-api.bscscoreview.com` |
| Signing secret | `AUTH_JWT_SECRET`, generated on first deploy, never shared with the live API |

## Safety guards

- Instance names `live`, `prod`, `production`, `main`, `default` and `www` are refused, and every generated name must differ from the live ones (`hr-api`, `hr-jobs`, `bscscoreview`, `scoreview-docs`, and so on).
- The live domains `bscscoreview.com` and `www.bscscoreview.com` and the Pages projects `bscscoreview` and `bscscoreview-staging` are refused as targets.
- `migrate` refuses any database that already has ScoReview tables but no `instance_migrations` ledger, which is what the live database looks like. It can only set up a new, empty database, or update one it set up itself.
- On a new database it removes the sample "Senrab ConsulTech" organisation that migration 0024 inserts. `bootstrap` creates one company and one HR admin, and only when the database has no people yet.
- The module list must be explicit (never `all`), so sample-data screens stay hidden. Demo login stays off.

## One-time setup (owner)

1. **Neon:** create a new project (for example `scoreview-wami`, AWS Europe (London)). Copy the **direct** connection string, not the `-pooler` one: Hyperdrive does the pooling.
2. **Cloudflare API token** (My Profile > API Tokens > Create custom token):
   - Account: Workers Scripts Edit, Workers KV Storage Edit, Workers R2 Storage Edit, Queues Edit, Hyperdrive Edit, Cloudflare Pages Edit, Account Settings Read.
   - Zone `bscscoreview.com`: Zone Read, DNS Edit, Workers Routes Edit.
3. **Resend:** confirm `bscscoreview.com` is a verified sending domain, then create a new API key with sending access for `wami`. Use a new key per instance so one can be revoked without touching the others.
4. **GitHub:** Settings > Environments > New environment `wami`, with secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL` and `MAIL_API_KEY`. Adding yourself as a required reviewer makes every deploy wait for your approval.
5. **Pages project `wami`:** must already exist with the custom domain `wami.bscscoreview.com`. The deploy reads its production branch and uploads to it.

## Deploy

Actions > Deploy client instance > Run workflow, on `main-custom`:

- First run: instance `wami`, command `all`, plus the client company name and the first HR admin's name and work email.
- Later releases: command `deploy` (and `migrate` when a release adds migrations; `all` does both).

Then open `https://wami.bscscoreview.com`, enter the admin's email and use the link that arrives. The HR admin adds leave types, people and review cycles from inside the app.

Locally, the same commands run with those secrets as environment variables: `node scripts/client-instance/cli.mjs all wami` from `hr-platform/`. Tests: `node --test scripts/client-instance/instance.test.mjs` (set `TEST_DATABASE_URL` to an empty, disposable PostgreSQL database to include the database tests).

## End of a trial

There is no automated teardown, on purpose. Delete in this order: the Pages project `wami`, the Workers `hr-api-wami` and `hr-jobs-wami`, the queues, the KV namespace, the R2 bucket (empty it first), the Hyperdrive config, the Neon project, the Resend key, and the GitHub environment. Record the date and who did it, as the trial agreement requires.
