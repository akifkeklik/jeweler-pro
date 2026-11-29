<div align="center">

<img src="public/logo.svg" alt="Jeweler Pro" width="96" height="96" />

# Jeweler Pro — Jewellery POS, Gold Pricing & Accounting

**Point of sale, stock, gold and accounting for jewellery shops, built for the Turkish market.**

Sell by the piece or by the gram at live gold prices. Keep pieces and fine gold in one stock. Every sale is posted to a double-entry ledger in the same database transaction.

**[▶ Try it live: jeweler-pro.vercel.app](https://jeweler-pro.vercel.app)**  
Demo login: `demo@jewelerpro.test` / `Demo-Jeweler-Pro-2026` (branch manager role, sample data)

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/akifkeklik/jeweler-pro?quickstart=1)

[![CI](https://github.com/akifkeklik/jeweler-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/akifkeklik/jeweler-pro/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-c9a227.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A522.12-339933?logo=node.js&logoColor=white)
![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7%20replica%20set-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

[Live demo](#live-demo) · [Deployment](#deployment) · [Features](#core-features) · [Sale flow](#how-a-sale-works-step-by-step) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Quick start](#quick-start) · [Engineering](#engineering-quality) · [Docs](#documentation) · [Roadmap](docs/ROADMAP.md) · [Article (Turkish)](https://medium.com/@akifkeklik/bir-kuyumcu-y%C3%B6netim-sistemi-geli%C5%9Ftirmek-finansal-do%C4%9Fruluk-veri-tutarl%C4%B1l%C4%B1%C4%9F%C4%B1-ve-ger%C3%A7ek-d%C3%BCnya-0aba9a233717)

<br />

<img src="docs/images/dashboard.png" alt="Jeweler Pro dashboard with live gold prices, KPIs and recent sales" width="900" />

</div>

> **Project:** Jeweler Pro, a full-stack business application
> **Developer:** [Akif Keklik](https://github.com/akifkeklik)
> **Live demo:** https://jeweler-pro.vercel.app
> **Repo:** https://github.com/akifkeklik/jeweler-pro

Jeweler Pro is a **Vue 3** and **Express 5** application on a **MongoDB replica set** for running a jewellery shop in Turkey. It prices pieces **by the gram at live gold prices** or at fixed prices, keeps **pieces and fine-gold pools** in one stock, and posts every sale to a **double-entry ledger** in the **same database transaction** as the stock movement, the payments and the audit record. Money is integer kuruş in **BigInt**, never floating point, and every business-data query is **scoped to one tenant** or refused.

---

## At a glance

- Sales: multi-line carts, discounts, **split payments** (cash, card, transfer, on account), returns, barcode scanning
- Pricing: **live has-gold quote**; prices older than 5 minutes are refused, never guessed
- Stock: per-branch pieces and fine gold, **no overselling under concurrency**, inter-branch transfers
- Accounting: **double-entry ledger**, tills, POS commission and settlement, daily Z report, reconciliation
- Compliance: **KDV** margin rules, **MASAK** identification threshold, **KVKK** masking and erasure
- Quality: **700+ tests**, Playwright flows and a **555-check visual and accessibility run** in CI

---

## Why

A jewellery shop isn't a generic retail store:

- A 22-karat bracelet's price changes every few minutes with the gold market.
- Labour (*işçilik*) is quoted in per-mille, per gram or as a fixed amount.
- Customers pay in cash, by card (with POS commission and settlement days) or on account.
- In Turkey, VAT on gold jewellery is charged on the margin above the gold value.

Jeweler Pro models these rules explicitly instead of approximating them. Money is stored in integer kuruş, weights in milligrams and purity in parts per 10,000. All arithmetic uses BigInt, and nothing financial ever touches floating point.

## Core features

### 1) Sales and POS
- Multi-line carts, line and basket discounts, **split payments** (cash, card, transfer, on account), returns and cancellation.
- Barcode scanning at the till and printable 80 mm sales slips.

### 2) Gold-aware pricing
- Gram pricing from the live has-gold quote: `weight × (purity + labour‰) × price`, or per-gram or fixed labour.
- Prices older than 5 minutes are refused, and the user enters a manual price instead.

### 3) Stock
- Pieces and fine-gold pools per branch, **conditional stock writes** (no overselling under concurrency).
- Inter-branch transfers with approval and reservation, Code 128 labels.

### 4) Accounting
- **Double-entry ledger**, cash and card tills, POS commission and bank settlement.
- Customer and supplier accounts, daily Z report and a full reconciliation endpoint.

### 5) Purchases
- Supplier invoices, payments and refunds, purchase returns at historical cost.

### 6) Turkish compliance
- **KDV** engine (bullion exempt, margin basis on gold jewellery, full price otherwise) behind an accountant-approval switch.
- **MASAK** identification threshold; **KVKK** identity masking, privacy-notice record and erasure.

### 7) Market data
- TCMB and GenelPara providers with **circuit breakers**, live-over-stale failover and quota awareness.
- **Market calendar**: at weekends and on public holidays the price screens show the last close, labelled as such, with the reopening time. FX and the gold ounce close for the weekend, while Kapalıçarşı gold still trades on Saturday. Closing prices are display only: a sale is never priced from them.

### 8) Multi-business and access control
- Tenant isolation at the data layer: an unscoped query **throws instead of leaking**.
- Roles plus fine-grained permissions, revocable device sessions and an audit trail.

### 9) Eight languages
- TR, EN, DE, FR, ES, RU, AR (right-to-left), ZH. Nine colour palettes, light and dark.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/sales.png" alt="Sales and POS" /><p align="center"><sub><b>Sales and POS</b>: payment status, open balances, returns</sub></p></td>
    <td width="50%"><img src="docs/images/products.png" alt="Product catalogue" /><p align="center"><sub><b>Catalogue</b>: gram-priced and fixed-price items, barcodes, stock levels</sub></p></td>
  </tr>
  <tr>
    <td><img src="docs/images/reports.png" alt="Reports" /><p align="center"><sub><b>Reports</b>: turnover, profit at cost, top sellers, Z report</sub></p></td>
    <td><img src="docs/images/customers.png" alt="Customers" /><p align="center"><sub><b>Customer accounts</b>: balances in TRY and gold</sub></p></td>
  </tr>
  <tr>
    <td><img src="docs/images/settings-business.png" alt="Business profile settings" /><p align="center"><sub><b>Business profile</b>: legal identity, KDV, MASAK and KVKK</sub></p></td>
    <td><img src="docs/images/login.png" alt="Sign in" /><p align="center"><sub><b>Sign in</b>: remember-me sessions, password reset</sub></p></td>
  </tr>
</table>

<sub>Screenshots use generated demo data and are reproducible with `npm run screenshots`.</sub>

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["Vue 3 SPA<br/>Vuetify · Vuex · i18n<br/>PWA app shell"]
  end
  subgraph API["Express 5 API"]
    MW["helmet · CORS/CSRF · rate limits<br/>JWT auth · tenant context · zod"]
    SVC["Domain services<br/>sales · purchases · cash · POS · transfers"]
    DOM["Pure domain core<br/>decimal · pricing · metals · VAT · commission"]
    LED["Ledger and inventory engine<br/>idempotency · reconciliation"]
    MKT["Market data worker<br/>TCMB · GenelPara · circuit breaker"]
  end
  DB[("MongoDB replica set<br/>multi-document transactions<br/>tenantGuard on every query")]
  EXT["Price providers"]

  SPA -- "HTTPS JSON · Bearer + HttpOnly refresh cookie" --> MW --> SVC --> DOM
  SVC --> LED --> DB
  MKT --> EXT
  MKT --> DB
```

**Key design decisions**

- **One transaction per business event.** A sale moves stock, posts the journal (revenue, KDV, COGS, inventory), records payments and card captures, and writes the audit entry atomically. A retried request with the same `Idempotency-Key` is applied once.
- **Pure domain core.** `backend/domain/*` has no I/O and is tested with hand-computed figures. Services orchestrate it.
- **Fail closed.** No live price means no automatic sale. No tenant means no access. Unsafe production configuration means the server does not start.
- **Documented assumptions.** Every rule with legal or accounting impact is listed in [BUSINESS_RULES.md](backend/BUSINESS_RULES.md) and marked for professional validation.

## How a sale works, step by step

`createSale` in [`backend/services/salesService.js`](backend/services/salesService.js):

**Before the transaction**
1. **Check the customer** inside the current tenant; an unknown or foreign customer is refused before any ledger account is created.
2. **Resolve prices:** for gram-priced products, fetch the live sell price of each metal (or the manual price the user entered). A missing or stale quote stops the sale.
3. **Pick the branch** that owns the stock, never implicitly the user's own branch.
4. **Plan card payments:** the POS provider and commission rule of each card payment are snapshotted.
5. **Load the business profile** (KDV, MASAK settings) and prepare the ledger accounts.

**Inside one MongoDB transaction**
1. Re-load the customer and **price every line**, checking available stock minus stock reserved for transfers.
2. Refuse an **overpayment**; enforce the **MASAK** threshold (the customer must be identified, and the identity is snapshotted on the sale) and the customer's **credit limit**.
3. **Move the stock** (pieces and fine gold) for every line.
4. **Post the journal:** revenue net of KDV, KDV payable, receivable, and cost of goods sold for the part with known cost; then one entry per payment, with card captures for settlement.
5. Save the sale, record the **`Idempotency-Key`** result, and write the **audit** entry.

If any step fails, nothing is written. Cancelling a sale **reverses** its journal entries and payments in the same way, in one transaction.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Vue 3, TypeScript, Vuetify 3, Vuex 4, Vue Router 4, Chart.js, Vite 6, vite-plugin-pwa |
| Backend | Node.js ≥ 22, Express 5, Mongoose 8, jsonwebtoken, helmet, zod, nodemailer |
| Database | MongoDB 7 replica set (transactions required) |
| Testing | Node test runner + mongodb-memory-server, Vitest + Vue Test Utils, Playwright |
| Tooling | ESLint, Prettier, vue-tsc, GitHub Actions, Dependabot, Docker |

## Live demo

**Hosted:** [jeweler-pro.vercel.app](https://jeweler-pro.vercel.app), signed in as **`demo@jewelerpro.test`** / **`Demo-Jeweler-Pro-2026`**. The demo account has the *branch manager* role: it can use sales, stock, cash, reports and the ledger, but cannot manage users. The data is shared sample data and may be reset at any time. The API runs on a free instance that sleeps after 15 minutes without traffic, so the first request after a pause can take about a minute.

> **Note on market prices in the hosted demo.** Live gold prices come from Turkish market data feeds, which do not serve requests from foreign data-centre addresses. Because the hosted API runs in Frankfurt, GenelPara refuses it (HTTP 403) and shows as unavailable there, so the gold panels stay empty; TCMB's official currency rates do load. Prices are live when the app runs locally (`npm run demo`). For production use, a licensed price feed is configured through environment variables, with no code change. By design, the app never prices a sale from missing or stale market data: it stops the sale instead of using a wrong price.

**In your own Codespace:** click **Open in GitHub Codespaces** above.
- The codespace installs everything and starts the demo.
- The app opens in a new tab after about 2–3 minutes on the first start.
- It runs in your own GitHub account; the free Codespaces quota is enough.

**On your machine** (Node.js 22.12+, no MongoDB or Docker needed):

```bash
npm ci && npm --prefix backend ci
npm run demo                            # http://localhost:8080
```

Sign in with **`demo@jewelerpro.test`** / **`Demo-Jeweler-Pro-2026`**.

The demo runs the real API on an in-memory MongoDB replica set and comes with:
- a shop profile
- gram-priced and fixed-price stock
- customers with open balances
- card, cash and transfer sales

Every start is a fresh shop, and nothing is written to disk.

## Quick start

### Requirements
- Node.js 22.12+ (24 LTS recommended)
- Docker (for MongoDB or the whole stack); not needed for `npm run demo`

### Clone

```bash
git clone https://github.com/akifkeklik/jeweler-pro.git
cd jeweler-pro
```

### With Docker (whole stack)

```bash
cp backend/.env.example backend/.env    # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose --profile app up -d --build
```

Open <http://localhost:8080> and sign in with the administrator from `backend/.env`. The API runs on <http://localhost:5000> (`/health/ready`).

### Local development

Requirements: Node.js 22.12+ (24 LTS recommended) and Docker for MongoDB.

```bash
docker compose up -d mongo              # single-node replica set rs0

cd backend
npm ci
cp .env.example .env                    # JWT_SECRET (≥ 32 chars), ADMIN_EMAIL, ADMIN_PASSWORD (≥ 14 chars)
npm run dev                             # http://localhost:5000

cd ..
npm ci
cp .env.example .env                    # VITE_API_URL=http://localhost:5000
npm run dev                             # http://localhost:8080
```

<details>
<summary><b>Windows (PowerShell) and troubleshooting</b></summary>

- Use `Copy-Item .env.example .env` instead of `cp`.
- Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- If port 5000 is taken, set `PORT=5001` in `backend/.env` and `VITE_API_URL=http://localhost:5001` in `.env`, then restart both.
- The frontend origin must be listed in `CORS_ORIGIN` (default `http://localhost:8080`).
- `Invoke-RestMethod http://localhost:5000/health/ready` should report `database: connected`.

</details>

### First steps in the app

1. **Settings → Business:** enter the company name, tax office and tax number. They appear on every receipt.
2. Leave **KDV** off until your accountant has approved the rules. Switching it on requires the approver's name.
3. Set the **MASAK identification threshold** with your compliance officer. No legal default is shipped.

## Deployment

The hosted instance is configured entirely from the repository:

| Part | Platform | Config |
|---|---|---|
| Web app | Vercel | [`vercel.json`](vercel.json): Vite build, SPA fallback, security headers |
| API | Render (Docker, Frankfurt) | [`render.yaml`](render.yaml) Blueprint: health check, generated `JWT_SECRET`, production settings |
| Database | MongoDB Atlas (replica set) | `MONGO_URI` secret on Render |

Vercel rewrites `/api` and `/health` to the Render API, so the browser talks to a single origin and the `SameSite=strict` refresh cookie and CSRF origin checks work unchanged. Every push to `main` redeploys both sides. Only `MONGO_URI`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` are entered by hand, once, when the Blueprint is created.

## Engineering quality

| Gate | What it checks |
|---|---|
| **700+ automated tests** | 430+ backend (real MongoDB replica set, HTTP end to end) and 270+ frontend unit tests, with coverage gates in CI (backend ≥ 93 % lines, 80 % branches, 90 % functions) |
| **End-to-end QA in CI** | Playwright flows (sign-in, POS, finance, transfers, books reconcile) and a 555-check visual run: every page in eight languages, light and dark, RTL, phone layout and axe-core accessibility (no serious or critical WCAG 2.1 AA violations) |
| **Tenant isolation** | `tenantGuard` rejects any business-data query without `businessId`. Cross-tenant HTTP tests |
| **Financial correctness** | Hand-computed expected figures, reconciliation after every workflow, concurrency tests for overselling |
| **API contract** | [`docs/openapi.json`](docs/openapi.json) covers every operation. A test fails if code and contract drift |
| **Static analysis** | ESLint (0 errors, no file over 600 lines), strict `vue-tsc` (no `any`), locale completeness in all 8 languages |
| **Supply chain** | `npm audit` (no high-severity runtime advisories), Dependabot, CodeQL, versioned base images |
| **Delivery** | Protected `main`: squash-only PRs that merge only on green CI. Multi-stage, non-root Docker images with health checks, JSON logs in production, optional error webhook |

```bash
npm run lint && npm run typecheck && npm test && npm run build   # frontend + lint for both
npm --prefix backend test                                        # backend, throw-away replica set
```

CI runs all of the above on every push and pull request, plus the end-to-end and visual QA, the dependency audit, CodeQL and both Docker builds.

## Project structure

```text
├── backend/
│   ├── domain/            # pure money, metal, pricing, VAT and commission rules (no I/O)
│   ├── services/          # sales, purchases, cash, POS, transfers, catalogue, fiscal seam
│   │   └── finance/       # ledger, inventory, idempotency, tenant context
│   ├── models/            # Mongoose schemas (+ plugins/tenantGuard.js)
│   ├── routes/            # HTTP layer
│   ├── middleware/        # auth, permissions, CSRF, rate limits, validation, errors
│   ├── providers/         # market-data providers with circuit breakers
│   ├── scripts/           # migrations, bootstrap, route listing
│   └── test/              # node:test suites (unit + HTTP integration)
├── src/
│   ├── pages/             # screens (sales, products, customers, reports, …)
│   ├── components/        # shared UI
│   ├── services/          # API client, auth session, barcode, receipt, printing
│   ├── i18n/              # 8-language message source and compiled catalogues
│   └── theme/             # palettes and design tokens
├── tests/                 # Vitest specs and Playwright e2e / visual QA
├── docs/                  # OpenAPI, ADRs, fiscal integration, roadmap, screenshots
├── deploy/                # nginx config for the web image
├── vercel.json            # hosted web app (rewrites /api to the API)
└── render.yaml            # hosted API (Render Blueprint)
```

## Documentation

| Document | Content |
|---|---|
| [BUSINESS_RULES.md](backend/BUSINESS_RULES.md) | Precision, metals, pricing, ledger, inventory, POS, VAT, MASAK, KVKK, plus assumptions to validate |
| [SECURITY.md](backend/SECURITY.md) | Sessions, tokens, CSRF, rate limiting, audit and data minimisation |
| [OPERATIONS.md](backend/OPERATIONS.md) | Backups, migrations with dry run, production checklist |
| [openapi.json](docs/openapi.json) | API contract |
| [FISCAL_INTEGRATION.md](docs/FISCAL_INTEGRATION.md) | Plan for e-Arşiv / e-Fatura / ÖKC integration |
| [ADR 0001](docs/adr/0001-branch-identity.md) | Branch identity decision |
| [ROADMAP.md](docs/ROADMAP.md) | What is next, and what is blocked on whom |
| [CONTRIBUTING.md](CONTRIBUTING.md) | PR size, commits, rules for AI-assisted code |
| [Article on Medium](https://medium.com/@akifkeklik/bir-kuyumcu-y%C3%B6netim-sistemi-geli%C5%9Ftirmek-finansal-do%C4%9Fruluk-veri-tutarl%C4%B1l%C4%B1%C4%9F%C4%B1-ve-ger%C3%A7ek-d%C3%BCnya-0aba9a233717) | Write-up of the design: integer money math, one transaction per sale, idempotency, the ledger, fail-closed pricing and tenant isolation (in Turkish) |

## Status

Jeweler Pro is a complete, tested application, but it is **not a certified fiscal or accounting system**. Legal invoices (e-Arşiv, ÖKC) are issued outside the app until an integrator is connected, and the KDV, MASAK and KVKK behaviour implements documented assumptions that need professional approval. See the [roadmap](docs/ROADMAP.md).

## License

[MIT](LICENSE) © 2026 Akif Keklik
