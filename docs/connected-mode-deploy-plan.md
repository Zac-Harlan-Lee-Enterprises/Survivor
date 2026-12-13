# Connected mode: deploy plan (ZT-7)

Goal: league members sign in with their own account and enter their own picks; the server enforces the rules; the commissioner can still correct anything, audited. This page is the ordered plan for a human to run. **Nothing here has been run against a cloud account.** What was and was not proven is listed at the end.

> **Do not deploy this stack until the two Medium items in "Must fix before deploy" below (M1, M2) are closed.** M1 is closed in code in this pull request; M2 is a change to `infra/template.yaml`, which agents may not edit (`AGENTS.md`), so it waits for a human-reviewed change.

## Must fix before deploy

`AGENTS.md` lists `infra/` as a sensitive path: agents propose the diff, a human reviews, applies and commits it with the `SECURITY-REVIEW:` trailer. So the template is **unchanged** here and these are the proposed changes (from the security audit of this pull request):

| ID | Problem in `infra/template.yaml` | Proposed change |
|----|----------------------------------|-----------------|
| **M1** | Tokens were kept in `localStorage`, shared by every site on the owner's `github.io` origin | **Done in this PR** (`src/data/api/auth.ts`: `sessionStorage`, tested). Side effect: a member signs in again in each new tab. |
| L7 | The sign-in handshake (state, PKCE verifier) defaulted to `localStorage` | **Done in this PR** (`stateStore` in `sessionStorage`, tested through a sign-in start) |
| **M1, remainder** | Tokens in `sessionStorage` still share an origin with every other site the owner publishes on `github.io`: a same-tab navigation or a silent PKCE sign-in from another page on that origin can still reach them | Closes only with a separate origin (a custom domain for this site). Otherwise it needs the owner's explicit acceptance before deploy |
| Low | The API's JWT authorizer does not check `token_use` (an access token for the same client is also accepted) | Proposed: accept as Low (owner's decision, not yet taken); the API only trusts claims it can use (sub, email) |
| **M2** | No throttling and no reserved concurrency: anonymous `/public/...` snapshot calls can run up cost | On `HttpApi` set `DefaultRouteSettings` (`ThrottlingBurstLimit: 20`, `ThrottlingRateLimit: 10`); on `ApiFunction` set `ReservedConcurrentExecutions: 10` (check the account's Lambda concurrency quota first: a new account may not allow a reservation) |
| L3 | `http://localhost:5891` is trusted by the production client (callback, logout) and by API and S3 CORS | A `LocalDevOrigin` parameter, empty by default, used in those four lists only when set |
| L4 | Lambda log groups never expire | Explicit `AWS::Logs::LogGroup` for both functions, `RetentionInDays: 30` |
| L5 | App client has no `ExplicitAuthFlows`; email changes need no re-verification; user names are case-sensitive; refresh tokens last 30 days | `ExplicitAuthFlows: [ALLOW_REFRESH_TOKEN_AUTH]`; `UserAttributeUpdateSettings.AttributesRequireVerificationBeforeUpdate: [email]`; `UsernameConfiguration.CaseSensitive: false` (cannot be changed on an existing pool, so it must be there on first deploy); `RefreshTokenValidity: 7` |

Further template items from the data review (also `infra/`, so also proposed, not applied): `DeletionProtectionEnabled: true` on the table (`DeletionPolicy: Retain` only protects against stack deletion, not `delete-table`); `OnDemandThroughput` (`MaxReadRequestUnits`, `MaxWriteRequestUnits`) as a table-level cost ceiling behind M2's throttling; optionally `SSESpecification` with the AWS-managed key for the table that holds email addresses. No `TableName` is set and the table is `Retain`, so deleting and redeploying the stack orphans the old table and starts an empty one: restore data by re-running the import against the old table name, not by redeploying blind.

Also a deploy step, before anything is switched on: **create an AWS Budgets alert** (for example a monthly cost budget of $5 with email alerts at 50% and 100%) on the account, so a runaway bill is noticed in days, not at month end.

## Decisions the owner makes first

1. **Which AWS account and region?** (The stack, its table, bucket and user pool live there. Example below uses `us-east-1`, the template's default.)
2. **Results from where?** `NflProvider=espn` (the same public ESPN scoreboard the site uses today, polled every 15 minutes, unofficial and may change) or `manual` (commissioner types every result). Recommended: `espn`, with manual entry as the fallback that always works.
3. **Who gets an account now?** Only 3 members are still alive this season (weeks 15 to 18 remain), and the server refuses eliminated members' picks. Invite the 3 survivors and the commissioner now, or all 30 so everyone can sign in and see their record.
4. **Cut over this season or next?** Switching the published site to connected mode ends the "commissioner records picks through a pull request" flow for everyone. A half-season cutover is supported (the import loads everything so far); starting next season on a fresh import is the lower-risk alternative.
5. **Who runs the deploy?** `sam deploy`, the import and the Cognito invites are human actions under `AGENTS.md`. A GitHub Actions deploy workflow (OIDC role) does not exist and is not part of this plan; adding one is a separate decision.

## What each step creates

| Step | Command | Creates / changes |
|------|---------|-------------------|
| 1 Build | `npm ci && npm run api:build` | local `backend/dist/` only |
| 2 Deploy stack | `sam deploy` | DynamoDB table (retained on delete, point-in-time recovery on), S3 images bucket (retained), Cognito user pool + Hosted UI domain + app client (no secret, no self sign-up), HTTP API with a Cognito JWT authorizer, two Lambda functions (api, sync), when `NflProvider=espn` an EventBridge schedule and its role |
| 3 Import | `npm run api:import` | rows in that table, headshot objects in that bucket |
| 4 Invite | `aws cognito-idp admin-create-user` | one Cognito user per invited member; Cognito emails each a temporary password |
| 5 Verify, then rehearse a sign-in | `scripts/verify-connected.sh`, local site | nothing |
| 6 Switch the site | six repository variables, re-run Pages | the published site now talks to the API |

## Steps

Requirements: Node 22+, the AWS SAM CLI (`brew install aws-sam-cli`), the AWS CLI, `jq`, and credentials for the chosen account in your shell. Keep the emails file **outside this repository** (it is public).

### 1. Build

```bash
cd <repo> && npm ci && npm run validate && npm run api:build
```

### 2. Deploy the stack

```bash
cp infra/samconfig.example.toml infra/samconfig.toml   # gitignored
# edit: region, and in parameter_overrides:
#   SiteOrigin=https://zac-harlan-lee-enterprises.github.io
#   SiteBasePath=/Survivor/
#   CognitoDomainPrefix=<globally unique, lowercase, e.g. sunday-survivors-xxxx>
#   DefaultLeagueId=league
#   NflProvider=espn            (or manual)
cd infra && sam validate --lint && sam build && sam deploy
```

`sam deploy` shows the change set first (`confirm_changeset = true`); read it. Note the stack outputs: `ApiUrl`, `CognitoAuthority`, `CognitoClientId`, `ImagesBaseUrl`, `TableName`, `UserPoolId`.

### 3. Load this season

First take an **on-demand DynamoDB backup** of the table (`aws dynamodb create-backup`), so a bad import can be rolled back; point-in-time recovery is on but a named backup is quicker to find.

Before the real run, note what a re-run does: it adds what is missing and does not overwrite league, season, profile, pick, result or email rows already stored, a pick the commissioner deleted stays deleted (deleting leaves a tombstone the import honours), weeks, league, season and their index rows are written only if absent (a run cut between a row and its index row is repaired by the next run), results already stored are not touched (a game another writer changes mid-run is skipped, not fatal), a headshot is imported once ever (one a member removed stays removed); the marker is written before the photo, so a crash in between loses that photo (add it by hand; likewise a crash between the photo row and the profile's `imageId` update leaves a photo with no link, and the marker stops a re-run from repairing it, so set it by hand) rather than bringing back a removed one, and an address already stored is kept (a different one in the file is reported as `emailsKept`, not applied). Duplicate or malformed addresses, or a playerId not in the roster, make it stop before writing anything.

Three more things to know before running it:
- **A pick the commissioner deleted by mistake cannot be undone by re-importing**: the tombstone is permanent by design (an expiry would let the pick come back). Enter it again by hand.
- **A crash while a headshot is being loaded can leave two loose ends**: the member's `profile.imageId` may point at an image row that does not exist (the uploader shows "Replace" and "Remove" for a member with no photo; either one clears it), and variant files already uploaded to the public bucket stay there at `images/<imageId>/<variant>` (the Remove button only deletes files that have an image row, so delete those objects by hand).
- **Permissions.** The import runs from the CLI under the operator's own credentials. Its pick writes are DynamoDB transactions, so the operator needs `dynamodb:ConditionCheckItem` as well as `PutItem`, `GetItem`, `Query` and `BatchGetItem`; without it the run stops with AccessDenied (safe: run it again once fixed).
- The report's `rowsKept` counts the weeks, league, season and index rows a conditional write found already there and left alone.

**Sealed picks (ZT-9).** Once picks are sealed, a pick before its deadline exists in the season file only as a `hiddenPicks` stub with no team. The import copies `picks` and cannot invent those, so a run while any week holds a stub would leave connected mode with no pick, scored as missing after the deadline. The import therefore **refuses** a source that still has `hiddenPicks` stubs, with a clear message (a refusal is safer than a warning someone scrolls past). While any sealed pick exists the import cannot run at all, so it has to run in a window when no stub is present: after a deadline's picks are promoted into the season file and before the next week's first sealed pick. A re-run in a later such window adds the newly promoted picks and leaves everything else alone.


Make the emails file (outside the repo):

```bash
npm run -s api:import -- --emails-template > ~/survivor-emails.json   # then fill in the addresses you have
```

Look before writing (no AWS needed; reads the public ESPN scoreboard):

```bash
npm run api:import -- --dry-run --emails ~/survivor-emails.json --results espn
```

Check the printed `standingsSummary.alive` matches the published leaderboard, and `weeksFailed` is empty. Then the real run:

```bash
export AWS_REGION=us-east-1 TABLE_NAME=<TableName> IMAGES_BUCKET=<bucket name from ImagesBaseUrl>
npm run api:import -- --emails ~/survivor-emails.json --results espn --headshots public
```

It writes (league and season last, so a run that stops early serves nothing) the league, season, 30 members, headshots (to `images/<id>/…`), 272 games, 210 picks and every final so far. It can be run again (for example once an email is added, or ESPN was down for a week) under the rules above. Stop merging pick pull requests before this run; a pick that arrives afterwards is entered by the commissioner in the app, or the import run again.

#### Rehearsal on a throwaway stack (what each step must show)

Use a real table from the template, the operator's real import credentials and the real CLI.
1. First import on an empty table exits 0: 30 members, 272 games, 210 picks, none already there, `headshotsUploaded` 60 (uploads on).
2. The table holds exactly 4 rows for league, season and the two index rows, 210 `PICK#` rows and no `PICKDEL#`. The public standings equal the published site's.
3. A second import straight after exits 0: 210 picks and 272 games already there, 0 results applied, 0 uploads, `rowsKept` = weeks + 4; the item count is unchanged apart from one audit row.
4. CloudTrail (or consumed-capacity logging) shows the pick writes were `TransactWriteItems` and succeeded under the operator role, which proves `dynamodb:ConditionCheckItem` is granted.
5. The commissioner deletes one pick through the API: `PICKDEL#` exists and `PICK#` is gone. Re-import: `picksDeleted` 1, pick still absent.
6. The commissioner removes one headshot through the API. Re-import: 0 uploads, no image row, `profile.imageId` null.
7. The commissioner renames the league, sets the season status, edits week byes and enters a manual result. Re-import: all four unchanged.
8. Delete the `SEASONS/SEASON#<id>` row by hand and re-import: `GET /seasons/<id>` works again. Repeat with `LEAGUES/LEAGUE#<id>`: the next sync visits the league.
9. Fault check: with a low `MaxWriteRequestUnits` (or the stack's planned cap) import into an empty season. No pick may be missing at the end: either the run succeeded, or it failed loudly (a throttled or conflicting pick write is raised, never counted as "already there") and a re-run completed it.
10. Run two imports at once, or an import racing a scripted pick write and delete on one key: no resurrected deleted pick, no missing pick. Record any `TransactionConflict`.
11. Take an on-demand backup before step 1 and restore it to a new table once. Record the deletion-protection state.
12. Record the consumed capacity of one full import (about 4 write units per pick plus about 1 per other row), to set the cost and the throughput cap from data.

### 4. Invite members (each gets their own account)

Cognito creates the user and emails them a temporary password; they choose their own on first sign-in. `email_verified=true` is required: the API links a first sign-in to the member only through a verified email that matches the one in the import.

```bash
jq -r 'to_entries[] | select(.value != "") | .value' ~/survivor-emails.json | while read -r e; do
  aws cognito-idp admin-create-user --user-pool-id <UserPoolId> --username "$e" \
    --user-attributes Name=email,Value="$e" Name=email_verified,Value=true \
    --desired-delivery-mediums EMAIL
done
```

Cognito's default sender is limited (about 50 emails a day) and can land in spam; tell members to look there. Resend with `--message-action RESEND`. The temporary password is valid 7 days.

### 5. Verify before anyone is switched over

```bash
VITE_API_BASE_URL=<ApiUrl> bash scripts/verify-connected.sh
```

Then a real sign-in, locally, before the published site changes (`http://localhost:5891/` is a registered callback). Put the stack outputs in `.env.local` (`VITE_DATA_MODE=connected`, `VITE_API_BASE_URL`, `VITE_COGNITO_AUTHORITY`, `VITE_COGNITO_CLIENT_ID`, `VITE_IMAGE_BASE_URL`, `VITE_DEFAULT_LEAGUE_ID=league`), run `bash init.sh`, and sign in as the commissioner and as one invited member. Confirm: sign-in returns to the site, "Make my pick" saves and survives a reload, another member's pick is not visible before the deadline, sign-out really signs out. Then:

```bash
SURVIVOR_TOKEN=<commissioner's ID token> SURVIVOR_PLAYER_ID=zac-harlan VITE_API_BASE_URL=<ApiUrl> bash scripts/verify-connected.sh --image
```

### 6. Switch the published site

Set these repository **variables** (not secrets; Settings, Secrets and variables, Actions, Variables):

| Variable | Value |
|----------|-------|
| `VITE_DATA_MODE` | `connected` |
| `VITE_API_BASE_URL` | `ApiUrl` |
| `VITE_COGNITO_AUTHORITY` | `CognitoAuthority` |
| `VITE_COGNITO_CLIENT_ID` | `CognitoClientId` |
| `VITE_IMAGE_BASE_URL` | `ImagesBaseUrl` |
| `VITE_DEFAULT_LEAGUE_ID` | `league` |

Re-run the "Deploy to GitHub Pages" workflow on `main`. Connected mode is never read-only, so sign-in and the pick screen appear. Then flip `connected-mode-deployed` and `connected-image-upload-real` in `feature_list.json` only after their verifications pass.

## Rollback

- **Site only (seconds):** delete the `VITE_DATA_MODE` variable (or set it to `demo`) and re-run the Pages workflow. The site is the read-only demo again and the commissioner records picks by pull request as before. The backend can stay up idle.
- **Backend off:** `sam delete` removes the API, functions, user pool, schedule and roles. The table and bucket are `Retain`: they stay (with the data) until you delete them yourself in the console or CLI.
- **Bad import:** run the import again after fixing the cause (it only adds); to start over, delete the retained table and re-deploy.

## Cost estimate (an estimate, not a bill)

Assumptions (friendly traffic only: this is **not** a bound against abuse, which is what M2 and the Budgets alert are for): about 30 members, 18 weeks (about 4 months), each member opens the site about 20 times a week, about 8 API calls per visit, plus anonymous readers: roughly 100,000 to 200,000 API requests a season, under 50,000 a month. Rates are public us-east-1 list prices as remembered, **not checked against the live AWS price list**.

| Item | Arithmetic | Per month |
|------|-----------|-----------|
| HTTP API | 50,000 requests x $1.00 per million | $0.05 |
| Lambda (512 MB, ~100 ms) | 50,000 x 0.1 s x 0.5 GB = 2,500 GB-s, inside the 400,000 GB-s free tier; sync every 15 min = 2,880 runs a month, also free tier | $0.00 |
| DynamoDB on demand | ~50,000 snapshot reads x ~20 read units = 1M units x $0.125 per million; writes under 2,000 | $0.15 |
| DynamoDB storage and PITR | under 5 MB; storage free to 25 GB; PITR $0.20 per GB-month | under $0.01 |
| S3 | 60 small images (~3 MB) plus GETs, browsers cache them; a generous 100,000 GETs x $0.0004 per 1,000 | $0.04 |
| Cognito | 30 users, far inside the free tier of 10,000 monthly active users | $0.00 |
| EventBridge Scheduler | 2,880 invocations, inside the 14M free tier | $0.00 |
| CloudWatch Logs | a few MB at $0.50 per GB, never expire (the template sets no retention) | $0.01 |
| **Total** | | **under about $0.50 a month, so under about $2 for the season** |

Data transfer stays inside the 100 GB monthly free allowance. The table and bucket keep costing cents after the season until deleted.

## Known limits and things to know

- The unofficial ESPN feed may change; manual entry (Commissioner, Results) keeps the league running. Games ESPN stops returning are left untouched.
- The sync function follows the league's current week and the one before; the import covers earlier weeks.
- Lambda log groups have no retention in the template (a small, growing cost). Setting one is a change to `infra/`, which needs human review.
- Members eliminated this season can sign in and read, but the server refuses their picks.
- Tokens live in `sessionStorage`, so a member signs in again in each new tab (the price of not sharing tokens with other sites on the same `github.io` origin).
- No shared password exists anywhere: each member has their own Cognito user. The site sends the member's **ID token** to the API, because a Cognito access token has no email claim and the first sign-in is linked by email.

## What was and was not verified (ZT-7)

Verified locally, with output kept in the pull request:

- `sam validate --lint` (SAM CLI 1.175.0, installed with brew) passes on `infra/template.yaml`, and `sam build` succeeds on the bundled handlers.
- The whole member journey passes against the real API code with an in-memory table, through the real browser adapters (`backend/src/e2e/memberFlow.test.ts`): own-account sign-in, pick, change before the deadline, hidden from members, visitors and the commissioner, refused after the deadline on the server clock, for a used team, a bye and an eliminated member, commissioner correction with a recorded reason, audit entries.
- The season import (`backend/src/import/seasonImport.test.ts`): imported standings equal the standings computed from the same season file with the same pinned finals (3 alive, 27 eliminated), a second run adds only what is missing (league, season, weeks, profiles, picks, results and stored emails are not overwritten; a pick the commissioner deleted stays deleted), duplicate or malformed emails are refused, no email exists in the source, headshot keys are rewritten to bucket keys, stale game ids are repointed.
- A dry run of the import with live ESPN results (`--dry-run --results espn`): 0 unknown games, and the 3 members alive are the 3 on the published leaderboard.
- The browser bundle builds in connected mode with sample variables.
- Sign-out: Cognito's discovery document lacks an end-session endpoint, which would have made Sign out throw. The code now derives the Hosted UI `/logout` endpoint and sends `client_id` and `logout_uri`; the test builds the real sign-out URL with `oidc-client-ts` and asserts it. That Cognito accepts that URL and ends its session is **not** verified.
- Tokens are held in `sessionStorage` (the tests run under jsdom with a stubbed `localStorage`, and assert both that the tokens and the sign-in handshake land in `sessionStorage` and that the stubbed `localStorage` stays empty).

**Known limits of the import (data review, not fixed here):** email uniqueness is checked in code against the roster and current-season members, not enforced in the data, so two members added through different routes with one address could both fail to sign in (nothing is linked to the wrong person); `--dry-run` previews into an empty store, so it cannot show what a re-run against the real table would skip; `saveGame(g, null)` is an unconditional write, so a game created by two writers at once can lose a result: a provider result comes back on the next sync, but a commissioner's manual result does not and must be entered again; every existence check reads with DynamoDB's default eventually consistent reads (the league, season, index rows, weeks and picks are written conditionally on absence, so a stale read cannot overwrite them there, and the counts in the report can be off; membership, profile, game, image row and image marker are read and then written without a condition, so a row another writer created within about a second before the read can be overwritten); a profile edited during an import can lose that edit (a window of seconds); the existing `POST /seasons/:id/picks/import` route overwrites by design and should not be mixed with this import; every test runs on the in-memory store, which differs from DynamoDB in ordering, consistency, pagination and limits, and `DynamoStore` has never run against DynamoDB or DynamoDB Local. **Run the import twice, delete a pick and a headshot, and run it again against a throwaway stack before the real one.**

**Not verified (needs the account or a human):** `sam deploy` itself and the resources it creates; Cognito Hosted UI sign-in, the invitation email, and the first-sign-in password change; that API Gateway's JWT authorizer accepts the ID token (it validates `aud` against the app client, as AWS documents) and passes the `email` and `email_verified` claims; `DynamoStore` against real DynamoDB (all tests use the in-memory store; DynamoDB Local was not pulled); presigned headshot upload to a real bucket and the import's headshot upload; CORS preflight from the Pages origin; `verify-connected.sh` against a live API (its anonymous paths were wrong, now `/public/...`, still unrun); the scheduled sync on AWS; real cost. Step 5 above is the rehearsal that closes most of these before the published site changes.
