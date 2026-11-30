# GraceFlow

GraceFlow is a church-management workspace for the Church of Christ, Lashibi. The frontend is a Next.js app; the separate `server/` package contains the NestJS/PostgreSQL API foundation.

## Run a local trial with fictional data

The local demo API is intended for UI and workflow trials only. It uses fictional records held in the Next.js server process, requires no database or real user credentials, and does not send messages to external providers.

1. Copy `.env.local.example` to `.env.local` in the project root.
2. Start the frontend:

   ```powershell
   npm run dev -- --port 3006
   ```

3. Open `http://localhost:3006/login` and choose **Enter demo workspace**.

The demo API is only enabled when `NEXT_PUBLIC_GRACEFLOW_DEMO_MODE=true` and `NODE_ENV` is not `production`. The workspace starts empty. Use **Reset demo data** in the sidebar to clear trial entries, then download the populated CSV template to import fictional sample members. Demo changes are shared by browsers using that running server, but are stored in memory and reset when the server restarts.

Use **Attendance** to record Sunday, Wednesday, or Friday totals for in-person worship and Zoom. Enter men, women, and children for each channel; record visitors separately as a subset of those counts, not as extra people. The Mid-week page uses the same form for Wednesday and Friday and shows the saved totals over time. Individual and family check-in is available only when connected to the production API; demo records remain fictional and in-memory.

The Overview attendance chart has a service selector for Sunday, Wednesday, and Friday trends. Attendance totals, giving entries, and report closing balances in demo mode are fictional and held in server memory; they do not enforce approvals. Do not treat demo records as authorization to spend.

With the production API enabled, use **Request funds** to submit an expense before spending. Every active elder, deacon, and ministry leader at submission is assigned a vote; the requester cannot approve their own request. Any rejection stops the request. Only unanimous approval authorizes spending. An administrator, elder, or deacon can then record the payment and receipt reference; only paid requests appear as expenses in the financial report. Administrators invite leaders and manage account roles in **Accounts & roles**. Invited users set their own password from a single-use email link. Resolve a leader's outstanding votes before deactivating that account.

The demo session is intentionally not real authentication. Do not expose the demo server to the public internet or enter real member, contact, attendance, or financial information. The demo routes return `404` in production.

## Run with the real API

Leave `NEXT_PUBLIC_GRACEFLOW_DEMO_MODE` unset or set it to `false`. Follow [server/README.md](./server/README.md) to configure PostgreSQL and start the NestJS API. The frontend uses `http://localhost:4000/api` by default; set `NEXT_PUBLIC_GRACEFLOW_API_URL` in `.env.local` if the API runs at another URL.

The production backend persists authenticated attendance breakdowns and individual/family check-ins, giving entries, financial report close details, member and household records, broadcast queue snapshots, and unanimous expense approvals. Member directory/import, attendance totals, giving, reports, and household management load from and save to the API. The demo workspace remains separate and uses fictional in-memory data. Production broadcasts can send through Twilio SMS/WhatsApp and Resend email; account invitations and password recovery use Resend. These paths require customer-owned provider accounts, verified senders, private environment configuration, and a continuously running API host. Do not enter real records in trial-only screens.

The test database used for local validation is `graceflowtest` (PostgreSQL folds an unquoted `graceflowTest` name to lowercase). Keep `server/.env` pointed at this test database while running migrations or integration tests. Never run these commands against a production database without a separately reviewed migration and backup plan.

To create the first administrator while in the project root, set `BOOTSTRAP_ADMIN_EMAIL` and a unique `BOOTSTRAP_ADMIN_PASSWORD` (at least 16 characters) in the private `server/.env`, apply the test-database migrations, then run:

```powershell
npm run admin:bootstrap
```

This command runs only once when no administrator exists. Remove the bootstrap password from `server/.env` immediately after successful creation. Do not paste credentials into chat or commit them.

## Vercel deployment and customer handover

The Next.js app can be deployed from the repository root as a Vercel project. Deploy the NestJS API and PostgreSQL database separately; the API requires a continuously available Node.js service and persistent PostgreSQL storage, so do not deploy it as a static Vercel frontend or use the local Docker Compose database in production.

Set these Vercel **Production** environment variables before deploying:

- `NEXT_PUBLIC_GRACEFLOW_API_URL=https://api.<your-domain>/api`
- `NEXT_PUBLIC_GRACEFLOW_DEMO_MODE=false`

Configure `APP_PUBLIC_URL`, Resend and Twilio credentials, approved senders/templates, and the database/API secrets on the API host only. See [server/README.md](./server/README.md) for the full list and setup. Do not put provider credentials in `NEXT_PUBLIC_*` variables.

Set the same API URL and demo-mode value for Preview only if those deployments point to a non-production API and test database. Redeploy after changing environment variables. Use a custom domain on the same site as the API (for example `app.example.com` and `api.example.com`) so the API's secure, `SameSite=Strict` refresh cookie works with browser credentialed requests. Configure the API's `WEB_ORIGIN` to the exact frontend origins, including any Vercel preview origins that are intentionally allowed.

Before the first production release:

1. Provision PostgreSQL and the API host, generate distinct JWT secrets and a 32-byte contact-encryption key, and configure all values privately in the host's secret manager.
2. Verify production CORS, HTTPS, health checks, and frontend login/refresh/logout against the hosted API.
3. Take a database backup and verify a restore before applying reviewed migrations. Never point test commands at production.
4. Bootstrap the first administrator securely, then remove the one-time bootstrap password.
5. Confirm scheduled backups, restore procedures, monitoring/alerts, an operator contact, and a rollback procedure with the customer.
6. Complete customer acceptance testing using test records before importing real member or financial data.

Before handover, provision and verify the customer-owned email/SMS/WhatsApp providers, set their credentials on the persistent API host, validate template/sender approval, configure database migrations and backups, and complete staff acceptance testing. Verify a real provider send only with test contacts and explicit customer authorization. Provider acceptance statuses do not prove final handset delivery.
