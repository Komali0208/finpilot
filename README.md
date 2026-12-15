# FinPilot

FinPilot is a personal finance dashboard that runs entirely on your own machine. You record income, expenses, refunds and transfers across your bank accounts and cash; FinPilot turns them into balances, monthly trends, category breakdowns and plain-language insights. Every figure is computed from a local PostgreSQL database, and PostgreSQL row-level security keeps each user's records private.

It ships with a one-click demo profile: twelve months of realistic, entirely fictional finances for **Aditi Rao, a Business Analyst in Bengaluru**.

- No cloud services, external APIs or paid dependencies
- Indian rupee throughout, with Indian digit grouping (₹1,23,456.00)
- Works on desktop and mobile widths

## Screenshots

| Overview | Analytics |
| --- | --- |
| ![Overview dashboard](docs/screenshots/overview.png) | ![Analytics page](docs/screenshots/analytics.png) |

| Transactions | Add a transaction |
| --- | --- |
| ![Transactions table](docs/screenshots/transactions.png) | ![Add transaction dialog](docs/screenshots/add-transaction.png) |

| Accounts | Categories |
| --- | --- |
| ![Accounts page](docs/screenshots/accounts.png) | ![Categories page](docs/screenshots/categories.png) |

| Sign in | Settings | Mobile |
| --- | --- | --- |
| ![Sign-in page](docs/screenshots/login.png) | ![Settings page](docs/screenshots/settings.png) | ![Overview on a phone](docs/screenshots/mobile-overview.png) |

All screenshots show the fictional demo profile. To regenerate them, start the app and run `npm run screenshots`.

## Features

**Overview**
- KPI cards for total balance, income, expenditure, net cash flow and savings rate. Each shows the change from the preceding period of equal length.
- Charts: income vs expenditure by month, account balance history, spending by category and monthly savings.
- Deterministic insights, top categories and recent activity.

**Transactions**
- Create, edit and delete income, expenses, refunds and transfers between your own accounts.
- Search, sort, page through results and filter by type, account, category and date.
- Export the current filtered view to CSV.

**Analytics**
- Period comparison table, category comparison, monthly breakdown with month-over-month change, unusual spending increases and savings trend.

**Accounts**
- Live balances, money in and out, and a 12-month balance history.
- Create, edit, archive and delete accounts. An account with transactions cannot be deleted, only archived.

**Categories**
- Spending distribution for the period. Income and expense categories with custom colours.
- Deleting a used category moves its transactions to another category of the same kind.

**Filters**
- A global date range: this month, last month, last 3, 6 or 12 months, year to date, or a custom range.
- Account and category filters update every figure on the page. Filters live in the URL, so any view can be bookmarked.

**Settings**
- Profile, default date range and, for the demo profile, a one-click data reset.

**Authentication**
- Register, sign in, sign out and persistent sessions, plus one-click demo access.

**Accessibility**
- Every chart has a table view and a screen-reader summary.
- Colour is never the only signal.
- The palettes were checked for colour-vision deficiency.
- Keyboard navigation, a skip link and reduced-motion support.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Route Handlers), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (Base UI primitives), Lucide icons, Geist font |
| Charts | Recharts 3 |
| Database | PostgreSQL 18, Prisma 6 ORM, hand-written SQL migration for constraints and RLS |
| Validation | Zod 4, shared by forms and API routes |
| Auth | Local email + password: Node `scrypt` hashes, random session tokens in HttpOnly cookies |
| Tests | Vitest 5 (unit + database), Playwright (end-to-end, desktop and mobile) |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React pages<br/>(charts, tables, dialogs)"]
  end
  subgraph "Next.js server (localhost:3410)"
    PX["proxy.ts<br/>redirects signed-out visitors"]
    RSC["Server Components<br/>(pages load data directly)"]
    API["Route Handlers /api/*<br/>Zod validation · same-origin check"]
    AUTH["lib/auth<br/>scrypt · sessions"]
    DATA["lib/data + lib/analytics<br/>queries and pure calculations"]
    SCOPE["withUser(userId)<br/>one DB transaction:<br/>set_config('app.current_user_id')"]
  end
  subgraph "PostgreSQL 18"
    RLS["Row-level security policies<br/>user_id = app_current_user_id()"]
    DB[("finpilot database")]
  end
  UI -->|"GET pages"| PX --> RSC
  UI -->|"fetch JSON"| API
  RSC --> AUTH
  API --> AUTH
  RSC --> DATA
  API --> DATA
  DATA --> SCOPE -->|"finpilot_app role"| RLS --> DB
```

- **Pages render on the server.** Each page resolves the session, opens one database transaction scoped to that user, loads exactly what it needs and renders. Charts hydrate on the client.
- **Mutations go through `/api/*` route handlers.** They check the session and the request `Origin`, validate the body with Zod, run inside the same user-scoped transaction, and return field-level errors.
- **Calculations are pure functions** in `lib/analytics/core.ts`. They work on integer paise, so there is no floating-point drift. They are unit-tested in isolation, and the database tests reconcile them against SQL `SUM`s.

```
app/
  (auth)/          login and register
  (dashboard)/     overview, transactions, analytics, accounts, categories, settings
  api/             JSON route handlers
components/        charts, dashboard widgets, forms, layout, shadcn/ui
lib/
  analytics/       calculations and insight rules
  auth/            password hashing, sessions
  data/            database queries per feature
  database/        Prisma client and the RLS-scoped transaction helper
  demo/            seeded demo-data generator
  validation/      Zod schemas
prisma/            schema, migrations, seed
scripts/           env and database setup, screenshots
tests/             unit, db and e2e suites
```

## Data model

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ accounts : owns
  users ||--o{ categories : owns
  users ||--o{ transfers : owns
  users ||--o{ transactions : owns
  accounts ||--o{ transactions : "booked to"
  categories ||--o{ transactions : classifies
  transfers ||--|{ transactions : "has two legs"
  accounts ||--o{ transfers : "from / to"

  users {
    uuid id PK
    varchar email UK "stored lower-case"
    text password_hash
    text name
    bool is_demo
  }
  sessions {
    char64 id PK "SHA-256 of the cookie token"
    uuid user_id FK
    timestamptz expires_at
  }
  accounts {
    uuid id PK
    uuid user_id FK
    text name
    enum type "salary, savings, current, cash, wallet, credit card"
    numeric opening_balance "NUMERIC(14,2)"
    bool is_archived
  }
  categories {
    uuid id PK
    uuid user_id FK
    text name
    enum kind "income or expense"
    text color
  }
  transfers {
    uuid id PK
    uuid user_id FK
    uuid from_account_id FK
    uuid to_account_id FK
    numeric amount "> 0"
    date date
  }
  transactions {
    uuid id PK
    uuid user_id FK
    uuid account_id FK
    uuid category_id FK "null only for transfer legs"
    uuid transfer_id FK
    enum type "income, expense, refund, transfer_out, transfer_in"
    numeric amount "NUMERIC(14,2), always > 0"
    date date
    text description
    enum payment_method
  }
```

Every table carries `created_at` / `updated_at`. Amounts are always positive; the `type` decides the direction.

PostgreSQL enforces integrity, not just the application:
- **Composite ownership keys.** Foreign keys such as `(account_id, user_id) → accounts(id, user_id)` make it impossible to book a transaction against another user's account.
- **CHECK constraints** cover positive amounts, a non-blank description, hex colours, dates from 2000, two different accounts per transfer, and a category being present exactly when the row is not a transfer leg.
- **A trigger** rejects an income booked to an expense category, or the reverse. A second trigger locks a category's kind once it is in use.
- **A unique index** lets each transfer have exactly one outgoing leg and one incoming leg.
- **Indexes** on `(user_id, date)`, `(user_id, account_id, date)` and `(user_id, category_id, date)` serve the dashboard queries.

## How the numbers are calculated

All amounts are handled as integer paise. "Period" means the selected date range, and the comparison period is the preceding range of the same length: the previous 6 months for "Last 6 months", or an equal number of days for a custom range.

| Figure | Definition |
| --- | --- |
| Income | Sum of `income` transactions |
| Gross expenditure | Sum of `expense` transactions |
| Refunds | Sum of `refund` transactions (money returned for an earlier purchase) |
| **Net expenditure** | Gross expenditure − refunds |
| **Net cash flow** | Income − net expenditure |
| **Savings rate** | Net cash flow ÷ income × 100. Shown as "No income" (never ∞ or NaN) when income is zero |
| **Category share** | Category's net expenditure ÷ total net expenditure × 100. Refunds reduce the category they belong to |
| **Change vs previous period** | (current − previous) ÷ \|previous\| × 100. When the previous value is 0, the change is shown as "New" with the absolute amount instead of a percentage. Savings rate changes are in percentage points |
| **Monthly change** | The same formula applied month over month in the monthly breakdown |
| **Average daily spending** | Net expenditure ÷ calendar days in the period (not only days with spending) |
| **Account balance** | Opening balance + income + refunds + transfers in − expenses − transfers out, up to the chosen date |
| **Total balance** | Sum of account balances at the end of the period |
| **Unusual increase** | A month where a regular category (median month ≥ ₹500) was ≥ 1.5× its median month and ≥ ₹1,500 above it. Needs three months of data |

**Transfers** move money between your own accounts. They change account balances but never count as income or expenditure. A transfer is stored once in `transfers` and as two linked legs in `transactions`; the transactions list shows it once.

**Insights** are fixed rules evaluated against those figures, with no AI or randomness. They cover:
- savings rate against the previous period
- largest category
- categories that rose or fell by at least ₹1,000
- unusual months
- a change in daily spending
- weekend spending share
- refunds received
- negative cash flow

## Security and row-level security

Two PostgreSQL roles separate duties:

| Role | Used by | Can do |
| --- | --- | --- |
| `finpilot_owner` | `prisma migrate deploy` only | Owns the schema. Not a superuser. |
| `finpilot_app` | The running web app | `SELECT/INSERT/UPDATE/DELETE` on app tables only. Owns nothing, `NOBYPASSRLS`, cannot read the migrations table |

**Row-level security is enabled and forced** on `accounts`, `categories`, `transfers` and `transactions`, and enabled on `users` and `sessions`. Every policy has the form:

```sql
CREATE POLICY transactions_owner ON transactions
  FOR ALL USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());
```

`app_current_user_id()` reads a transaction-local setting. The app never queries user data outside `withUser(userId, …)`, which opens a transaction and first runs `SELECT set_config('app.current_user_id', $1, true)`. The setting is discarded when the transaction ends, so a pooled connection can never carry one user's identity into another request. With no identity set, every query returns zero rows.

Before a user is known, sign-in and session lookup need to read `users` and `sessions`. They do it through four narrow `SECURITY DEFINER` functions (`auth_find_user_by_email`, `auth_session_user`, …). Each returns only what it must: an id and a password hash for one email, or a user id for one session hash.

Other measures:
- **Passwords** are hashed with `scrypt` (N = 2¹⁵, r = 8, p = 1, 16-byte salt). Unknown emails are checked against a dummy hash, so response timing does not reveal which emails exist.
- **Sessions** use 32 random bytes in an `HttpOnly`, `SameSite=Lax` cookie. The database stores only the SHA-256 of the token, and sessions expire after 30 days. Sign-out deletes the session.
- **Request checks.** Mutating API routes reject requests whose `Origin` is not the app itself. All input is validated with Zod, and ids are checked for ownership before use.
- **Response headers** include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: same-origin`.
- **CSV safety.** Exports neutralise spreadsheet formulas (`=`, `+`, `@`…).
- **No secrets in git.** Credentials live only in `.env`. The repository contains `.env.example` with placeholders, and the rendered setup SQL is git-ignored.

The database test suite proves these properties against a real PostgreSQL instance; see [Testing](#testing).

## Getting started

### Requirements

- Node.js 20.19 or newer (tested on 22)
- PostgreSQL 16 or newer running locally (tested on 18), and its superuser (`postgres`) password for the one-time setup

### 1. Install

```powershell
git clone https://github.com/Komali0208/finpilot.git
cd finpilot
npm install
```

### 2. Create `.env` with fresh random passwords

```powershell
npm run env:init
```

This copies `.env.example` to `.env` and replaces the placeholders with random passwords for the two FinPilot roles. Edit the host or port in `.env` if your PostgreSQL does not listen on `localhost:5432`.

### 3. Create the roles and databases (once)

```powershell
npm run db:setup-sql
```

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -d postgres -f scripts\db\setup.local.sql
```

On macOS or Linux, run `psql -U postgres -h localhost -d postgres -f scripts/db/setup.local.sql`.

`psql` asks for your `postgres` password. The script only adds the `finpilot_owner` and `finpilot_app` roles and the `finpilot` and `finpilot_test` databases. It never changes existing roles, databases or settings, and it is safe to run again.

### 4. Create the tables and load the demo profile

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

### 5. Run

```powershell
npm run dev
```

Open http://localhost:3410 and choose **Explore the demo profile**. You can also sign in with `aditi.demo@finpilot.local` / `FinPilot-demo-2026`, or register your own account.

To run the production build, use `npm run build` and then `npm start`.

## Demo dataset

`lib/demo/generator.ts` builds the demo profile from a seeded pseudo-random generator (mulberry32, seed `68500`). The same seed and end date always produce identical data. The twelve months end today; set `DEMO_ANCHOR_DATE` to pin them.

| | |
| --- | --- |
| Profile | Aditi Rao, Business Analyst, Bengaluru, ₹68,500 monthly salary |
| Accounts | Salary account, savings account, cash wallet. Banks and employer are fictional and labelled so |
| Volume | 654 transactions + 29 transfers over 12 months (anchor 15 Dec 2026) |
| Recurring | Salary on the 1st, rent (₹15,000, raised to ₹15,750 mid-year), monthly savings transfer, broadband, mobile, electricity, LPG, subscriptions, metro recharges, ATM withdrawals |
| Variable | Groceries, dining and food delivery, transport, shopping, entertainment, personal care, health. Each is drawn within a realistic monthly range |
| One-off events | Annual bonus, occasional freelance income, a dental bill, weekend and holiday trips, a phone purchase, Diwali and festival spending, gifts, quarterly savings interest |
| Refunds | Returns of earlier online purchases, booked against the original category |
| Reconciliation | Opening balance + all activity = closing balance for every account; no account ever goes below zero |

Every name, merchant reference, account and amount is fictional. A unit test checks the count range, the category ranges, the reconciliation and the determinism.

## Testing

| Suite | Command | What it covers | Result |
| --- | --- | --- | --- |
| Unit | `npm run test:unit` | Money parsing and INR formatting, date maths, every analytics formula and edge case (zero income, zero previous period, refunds, transfers), insights, filters, Zod schemas, CSV escaping, password hashing, demo-data determinism and reconciliation | **52 passed** |
| Database | `npm run test:db` | Against a real PostgreSQL database: app role cannot bypass RLS or own tables; no rows without an identity; user B cannot read, update, delete, insert for, or book against user A's data; ownership keys, CHECK constraints and triggers; transfers excluded from income and expense; refunds; empty and zero-income periods; dashboard totals equal SQL `SUM`s; balances reconcile | **28 passed** |
| End-to-end | `npm run test:e2e` | Builds production and drives Edge or Chromium: route protection, register, login and logout errors, demo login, filters and custom ranges, create, edit and delete transactions and transfers, search, sort, pagination, CSV download, all pages, cross-user API isolation, a phone viewport with no horizontal overflow | **11 passed** |

The database and end-to-end suites use the separate `finpilot_test` database, which they wipe and re-migrate on every run. Your real data is never touched. `npm run verify` runs lint, typecheck, unit and database tests and a production build.

Other checks done for this release:
- `npm ci` → typecheck → lint → tests → build on a fresh clone
- Visual review of every page at 1440 px and 375 px
- Server render times of 40–210 ms per page on the production build with the demo dataset

The included GitHub Actions workflow runs the same suites against a PostgreSQL 18 service container.

## Limitations

- **Single currency.** Everything is in INR. There is no multi-currency support or exchange rates.
- **Manual entry only.** There is no bank-statement import or bank connection; you can export CSV but not import it.
- **No budgets, recurring-transaction automation or goals.** Recurring items in the demo are generated data, not scheduled rules.
- **Credit cards are modelled as accounts.** Their balance goes negative as you spend; there are no statements or due dates.
- **No password reset or email verification.** This is a local, offline app with no mail service. Sessions are not bound to devices, and there are no login rate limits.
- **Insights are rule-based.** They describe what happened; they are not financial advice.
- **Dates are calendar dates without times.** "Today" uses India Standard Time.
- **Designed for local use.** To serve FinPilot over a network, put it behind HTTPS and set `COOKIE_SECURE="true"`.
