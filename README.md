# AI-Powered Business Intelligence Platform for Nigerian SMEs

This is the working software artefact accompanying the Master's in Information
Technology (MIT) dissertation (*AI-Powered Business Intelligence Platform for
Small and Medium Enterprises' Decision-Making: A Study of Nigerian SMEs*,
Department of Computer Science, University of Lagos, Chapters 1–5).

It implements a mobile-first, cloud-native web application where a Nigerian
retail SME owner logs daily sales, stock movements, and operating expenses, and
receives plain-language predictive alerts — stockout warnings, slow-selling
period alerts, and unusual-spending flags — alongside a multilingual,
retrieval-augmented conversational business advisor.

## Stack

- **Presentation:** Next.js 14 (App Router) + TypeScript, Tailwind CSS,
  Radix UI / shadcn-style components, Motion, Sonner, `react-markdown`, and
  Redux Toolkit Query (RTK Query) for caching and automatic cache invalidation.
- **Application / API:** Next.js Route Handlers and Edge Middleware with
  stateless signed-cookie JWT sessions (`jose` + `bcryptjs`) and atomic
  multi-tenant registration (`where: { businessId }` row-level isolation).
- **Predictive Analytics (`src/lib/ai/`):** Three in-process, zero-training
  statistical algorithms designed for cold-start SME data volumes — 7-day
  sales-velocity stockout prediction (`stockout.ts`), 4-week rolling-baseline
  slow-selling detection (`slowPeriod.ts`), and chronological category z-score
  expense anomaly detection (`anomaly.ts`), orchestrated by `insightEngine.ts`.
- **Conversational AI (`src/lib/ai/`):** Retrieval-Augmented In-Context
  Grounding (`businessContext.ts` + `llmAssistant.ts`) using the Google Gemini
  API with pre-inference 5-language dynamic dialect detection (Standard English,
  Nigerian Pidgin, Yoruba, Igbo, and Hausa) and a 9-intent deterministic
  semantic fallback (`conversational.ts`).
- **Data Persistence:** Managed PostgreSQL (Supabase) via Prisma ORM 6.7 with
  pooled runtime connections (`DATABASE_URL`) and direct CLI connections
  (`DIRECT_URL`).
- **Deployment:** Netlify Serverless Edge Platform (`@netlify/plugin-nextjs`,
  `netlify.toml`).

---

## Authentication Architecture (FR-01, NFR-02, NFR-04)

Authentication uses an edge-compatible, stateless signed-cookie JWT architecture
(`jose` Web Crypto API + `bcryptjs`):

- **Avoids External Auth Round Trips:** Verifies session tokens locally at the
  network edge without external network calls to third-party identity providers,
  reducing authentication latency on constrained mobile connections.
- **Atomic Multi-Tenant Registration:** Creates both the `User` record and the
  associated `Business` profile in a single atomic database transaction so
  row-level tenant isolation applies immediately.
- **Cookie Security:** Issues HS256-signed `httpOnly`, `sameSite=lax` session
  cookies (with `secure: true` in production) and requires `SESSION_SECRET` to
  be configured in production.

---

## Database & Environment Setup

The application uses Prisma Client with PostgreSQL (e.g., Supabase or a local
PostgreSQL instance). Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

- `DATABASE_URL` — Pooled/runtime PostgreSQL connection string used by Prisma Client.
- `DIRECT_URL` — Direct PostgreSQL connection string used by Prisma CLI (`db:push`).
- `SESSION_SECRET` — Long random secret used to sign JWT session cookies (required in production; e.g., `openssl rand -hex 32`).
- `GEMINI_API_KEY` *(optional)* — Google Gemini API key for the multilingual conversational advisor. If omitted, the assistant automatically falls back to the 9-intent deterministic responder.
- `GEMINI_MODEL` *(optional)* — Gemini model name (defaults to `gemini-3.5-flash-lite`).

`npm install` generates the Prisma client automatically via `postinstall`. After
changing `prisma/schema.prisma`, run `npm run db:generate`. For a new database,
run `npm run db:push` to create the tables.

## Getting Started

```bash
npm install
npm run db:push      # creates the application tables in PostgreSQL
npm run db:seed      # seeds demo evaluation account + 12 Nigerian SME showcase accounts
npm run dev          # http://localhost:3000
```

Demo evaluation login: **demo@adaezestores.ng** / **Showcase2026!**

The seeded demo account (`demo@adaezestores.ng`) contains the deterministic
5-week retail SME evaluation dataset (4 staple stock items, 58 sales records,
and 20 categorised expenses from Chapter 4, Table 10) so all three predictive
algorithms trigger reproducible alerts on first login:

- **Stockout Prediction:** Cooking Oil (5L) critical alert (~2 days remaining).
- **Slow-Selling Detection:** Milk Cartons (Pack of 12) warning (~71% below 4-week baseline).
- **Expense Anomaly Detection:** Transport ₦16,500 warning (`z = +56.39`, 4.8× usual mean).

### Verification & Production Build

```bash
npm run lint         # ESLint check (next/core-web-vitals)
npx tsc --noEmit     # static TypeScript type check
npm test             # runs predictive algorithm & dialect detection unit tests (Table 10)
npm run build        # production Next.js build
npm run start        # serve production build locally
```

## Project Structure

```text
src/
  app/
    login/, register/             — authentication & atomic business onboarding pages
    (app)/dashboard, log, chat    — protected main screens (KPIs/insights, ledger, AI chat)
    api/                          — route handlers (auth, business, stock, sales,
                                    expenses, insights, chat, showcase-accounts)
  lib/
    ai/
      stockout.ts                 — 7-day sales-velocity stockout heuristic (Eq. 1–2)
      slowPeriod.ts               — 4-week rolling-baseline deceleration detector (Eq. 3)
      anomaly.ts                  — chronological category z-score detector (Eq. 4)
      insightEngine.ts            — atomic insight orchestration & persistence
      businessContext.ts          — live BusinessSnapshot builder for in-context RAG
      llmAssistant.ts             — 5-language detectLanguage() + Gemini/Anthropic client
      conversational.ts           — RAG orchestration + 9-intent deterministic fallback
    auth.ts                       — JWT cookie signing/verification & bcrypt hashing
    currentBusiness.ts            — authenticated tenant resolver (requireCurrentBusiness)
    prisma.ts                     — singleton Prisma Client
    showcase.ts                   — fixed allowlist of seeded showcase demo emails
    utils.ts                      — formatting & class utilities
  components/                     — mobile bottom nav, desktop sidebar, dialogs, UI primitives
  store/                          — Redux store + RTK Query API slice
prisma/
  schema.prisma                   — relational schema (Chapter 3, Figure 7)
  seed.ts                         — evaluation demo dataset + 12 Nigerian SME showcase accounts
tests/
  predictive-models.test.ts       — automated verification of Table 10 & 5-language classifier
```
