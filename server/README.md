# GraceFlow API foundation

This package is the PostgreSQL-backed NestJS foundation for the single Lashibi congregation. It defines member and household records, append-only channel-consent history, broadcast drafts/schedules, and per-channel delivery recipients.

## Local setup

Run these commands from `server/` in PowerShell. From the project root, `npm run admin:bootstrap` is also available and forwards to this package:

```powershell
Copy-Item .env.example .env
npm install
docker compose up -d db
npm run migration:run
npm run admin:bootstrap
npm run start:dev
```

Before starting the API, generate unique values and place them in the untracked `.env` file. Generate both JWT secrets with at least 32 random bytes; generate `CONTACT_ENCRYPTION_KEY` as base64 of exactly 32 random bytes. A PowerShell helper is:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Use the first command for each JWT secret and the second for the contact key. Set `BOOTSTRAP_ADMIN_EMAIL` and a unique `BOOTSTRAP_ADMIN_PASSWORD` of at least 16 characters in `server/.env`, run `npm run admin:bootstrap` once after migrations, then remove the bootstrap password from `.env`. The command will fail with a configuration message if the password is missing; do not share the password in chat.

If an active administrator already exists but its password is unknown, run `npm run admin:reset-password` from `server/` in a trusted local terminal. The command prompts for the admin email and a new password without echoing the password, requires typing `RESET` to confirm, and only resets a matching active administrator; it does not create or activate accounts. It uses `DATABASE_URL_UNPOOLED` when configured and revokes that account's existing sessions. Do not run it from the deployed service or expose it as an API endpoint.

The health endpoint is `GET http://localhost:4000/api/health`. It returns `200` only when PostgreSQL is reachable. Auth endpoints include `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/password-recovery`, `POST /api/auth/password-recovery/complete`, and `POST /api/auth/invitations/accept`. Web login returns a short-lived access token and stores the rotating refresh token in an `HttpOnly`, `SameSite=Strict` cookie; native clients identify with `X-Client: native` and must store refresh tokens in the platform secure store.

Administrator-only user routes are `GET /api/users`, `POST /api/users/invitations`, `POST /api/users/:id/invitation`, `PATCH /api/users/:id/role`, and `PATCH /api/users/:id/active`. Attendance staff can use `GET /api/attendance/check-ins?serviceId=sunday&date=YYYY-MM-DD`, `POST /api/attendance/check-ins`, and `PATCH /api/attendance/check-ins/:id/check-out`; only administrators can manage member guardian links.

Member read routes (`GET /api/members`, `GET /api/members/:id`, `GET /api/members/:id/consents`) require administrator or elder roles. Member create/update and consent changes require administrator role. Contact values are decrypted only by these protected API responses.

## Invitations, passwords, and administrator accounts

Administrators manage accounts in the workspace's **Accounts & roles** screen. Invites create inactive accounts and send a single-use setup link; users choose their own password. `POST /api/auth/password-recovery` always returns a generic response, while reset links expire after one hour. Invitation links expire after 72 hours. Tokens are random, stored only as SHA-256 hashes, single-use, and rate-limited; password reset revokes all refresh sessions. Role changes revoke sessions, and the API blocks self-demotion/deactivation and demotion/deactivation of the last active administrator. Existing finance leader provisioning now uses the invitation flow.

Set `APP_PUBLIC_URL` to the canonical HTTPS frontend URL so account links point to the deployed workspace. Set `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` to deliver account emails. If email is not configured, administrator invitation requests return an explicit error and the pending invitation can be resent after configuration. Password recovery keeps its generic response to prevent account enumeration; delivery failures are logged without logging token values or email contents.

## Expense approvals

Run `npm run migration:run` after updating to add leader display names and the finance request/approval tables. Administrators invite elder, deacon, ministry-leader, and member accounts from **Accounts & roles**; role assignment and account activation are available there.

`POST /api/finance/expense-requests` records a pre-spend request and snapshots all active elders, deacons, and ministry leaders except the requester. Each assigned leader votes once using `PATCH /api/finance/expense-requests/:id/decision`; rejection requires a reason and closes the request. The API only changes a request to `approved` after every assigned leader approves. `PATCH /api/finance/expense-requests/:id/payment` records payment only for an approved request. `GET /api/finance/expense-requests` returns the approval roster and decisions to authenticated staff. Only administrators can manage leader accounts; deactivation is blocked while the leader has pending votes. These changes are recorded in the append-only audit log.

This approval flow does not replace banking controls or independently verify a transfer. Configure backups, access monitoring, and an external financial reconciliation process before using it for real disbursements. Finance screens do not replace independent reconciliation or second-person review.

The configured local test database is `graceflowtest`. PostgreSQL folds unquoted identifiers to lowercase, so the pgAdmin name `graceflowTest` appears as `graceflowtest`. For Neon, set `DATABASE_URL` to the pooled connection string for application traffic and `DATABASE_URL_UNPOOLED` to the direct connection string (the hostname must not contain `-pooler`). The migration data source uses `DATABASE_URL_UNPOOLED` when present; `npm run migration:run` applies every pending migration, including finance approvals and operational records. Verify the target before running migrations, and keep the test database separate from live church data.

Run the PostgreSQL-backed schema and constraint test after migrations with:

```powershell
$env:GRACEFLOW_TEST_DATABASE = "true"
npm test
Remove-Item Env:\GRACEFLOW_TEST_DATABASE
```

The test runs its writes in a transaction and rolls them back. Finance approval policy is covered by service tests for requester exclusion, unanimous approval, and rejection. Standard `npm test` skips only the database-backed check when `GRACEFLOW_TEST_DATABASE` is unset.

Before any real disbursement use, configure automated database backups and verify a restore; review administrator/leader access; reconcile giving against independent cash counts and bank statements; and retain a second-person review. These operational safeguards are not automated by the application. The compose credentials are for local development only. Replace them before any shared or deployed environment. Do not commit `.env` or provider credentials.

## Production API hosting

Host this NestJS package as a persistent Node.js service with a separately managed PostgreSQL database. The production build command is `npm run build`; the start command is `npm run start`. Configure `PORT`, `DATABASE_URL`, `DATABASE_SSL`, distinct `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values (at least 32 random bytes each), `CONTACT_ENCRYPTION_KEY` (base64 for exactly 32 random bytes), token TTLs, and `WEB_ORIGIN` in the host's secret manager. Set `WEB_ORIGIN` to a comma-separated allowlist of exact HTTPS frontend origins. Keep the frontend and API on subdomains of one customer-owned site so the secure `SameSite=Strict` refresh cookie remains usable.

### Deploying the API on Render

Set the Render service's root directory to `server`, build command to `npm install && npm run build`, and start command to `npm run start`. Add environment variables in the Render dashboard; Render does not load the local `server/.env` file. In particular, set `DATABASE_URL` to the Neon pooled connection string and `DATABASE_SSL=true`. `DATABASE_URL_UNPOOLED` is only needed when running migrations or the admin bootstrap command. If the service log says `Configuration key "DATABASE_URL" does not exist`, add that variable to the Render service and redeploy.

For account emails set `APP_PUBLIC_URL`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL`. For SMS set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_SMS_FROM` (E.164 number). WhatsApp additionally requires `TWILIO_WHATSAPP_FROM` and an approved `TWILIO_WHATSAPP_CONTENT_SID`; the broadcast text is passed as template variable `1`. Do not enable a channel until its sender and provider account are verified. No provider credentials are needed to build or run tests, and tests must not send real messages.

Keep schema synchronization disabled. For each release, review the pending migration SQL, take and verify a database backup, then run `npm run migration:run` once as a release operation before routing customer traffic to the new API. Do not run migrations as part of every service startup. Configure database backup retention, restore drills, health monitoring for `/api/health`, error alerts, and a rollback procedure. Apply the first-administrator bootstrap procedure above and remove the bootstrap password immediately afterward.

Member and household APIs require authenticated administrator or elder access to read; only administrators can create, update, and remove households or change member records. Household deletion is rejected while members remain assigned. The communications API stores consent-filtered broadcast/recipient snapshots and dispatches queued or due records from the persistent API process every 30 seconds. Latest channel consent is rechecked immediately before send. Per-recipient provider acceptance/failure and attempt counts are retained; retry targets only failed recipients, never those already marked sent. A provider "sent" status means accepted by the provider, not confirmed handset delivery. Provider credentials and approved senders must be installed before queued messages can be sent. This worker requires a continuously running API host, not a serverless-only function.

Attendance check-in is service/date-specific and supports member and named-visitor records. A member can have one check-in per service. Administrators create authorized member-to-guardian links for members in the same household; staff must select one of those guardians to check the member out. Visitor check-out does not provide child-pickup authorization. The app does not infer a person's age, independently verify pickup identity, or record medical notes; administrators must verify and maintain guardian authorization with the customer before use.

## Data safety

- Schema changes are migration-only; TypeORM synchronization is disabled.
- Member phone and email columns are `bytea` ciphertext and excluded from default entity reads. The member API encrypts these values with AES-256-GCM; the key must be provided outside source control and backed up securely for recovery.
- Consent decisions are append-only. An opt-out is a new event, not an update or deletion of the earlier opt-in.
- Member and broadcast history is protected from cascading deletion so delivery and consent records remain attributable.
- Passwords use scrypt, access JWTs are short-lived, and refresh tokens are stored as SHA-256 hashes and rotated on use. A database-backed session check makes logout revocation immediate.
- Login and refresh routes are rate-limited. Protected member endpoints require a valid session and role; there is no public signup route.
- Audit records are append-only and written in the same transaction as member, consent, attendance, giving, report close, account, and expense approval/payment changes.
- Provider network responses, account email delivery, and authorization failures must be monitored. No delivery callback integration is configured; retain provider dashboards as the source for final delivery confirmation.