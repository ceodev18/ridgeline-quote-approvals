# Ridgeline Quote Approvals

FDE technical challenge — quote pricing, approval routing, and audit for Ridgeline Industrial Supply.

## Repository

https://github.com/cespinoza-lynxlabs/ridgeline-quote-approvals

Monorepo (`apps/api`, `packages/domain`, `packages/application`, `packages/infrastructure`, `packages/shared`). Read-only fixtures live in `data-pack_platform/` (do not modify).

## How to Run

Requires **Node 20+** and `pnpm`.

```bash
pnpm install
pnpm run build

# Optional: live stock API (otherwise stock_fixture.json is used)
python3 data-pack_platform/mock_stock_api.py

# Challenge deliverable: outputs/routing_results.json (10 drafts)
pnpm run generate:routing-results

# HTTP API (default port 3000)
pnpm run start:api

# Tests and typecheck
pnpm test
pnpm run typecheck
```

Review API examples (headers `X-Actor-Id`, `X-Actor-Role`):

```bash
curl -H 'X-Actor-Id: S01' -H 'X-Actor-Role: quote_specialist' \
  http://localhost:3000/v1/approvals

curl -X POST -H 'Content-Type: application/json' \
  -H 'X-Actor-Id: S01' -H 'X-Actor-Role: quote_specialist' \
  -d @data-pack_platform/draft_quotes.json \
  http://localhost:3000/v1/drafts
```

Configuration is environment-based. See `.env.example` (`DATA_PACK_ROOT`, `POLICY_NOW`, `STOCK_API_BASE_URL`, `STOCK_USE_HTTP`, `PORT`, `DATABASE_URL`).

## Approach

**Pricing.** Lines use contract price when valid on the reference date (`POLICY_NOW`), otherwise list price. Expired contracts fall back to list and flag the line. Header `proposed_discount_pct` applies on top of resolved line prices. **Effective discount** = `1 - (net total / list total)` drives approval tiers (not the proposed % alone).

**Stock.** Parts are resolved via `stock_fixture.json` locally or the Stock HTTP client when `STOCK_USE_HTTP=true` (timeout, batching, 503 retries). Missing, empty, stale, or unavailable stock becomes **specialist review flags** — quotes still price and route.

**Routing.** Thresholds live in `config/approval-policy.yaml` (mirrors `data-pack_platform/approval_rules.md`). VP (>25% effective discount) beats regional (>15% or net ≥ $25k); specialist-only otherwise. Approvers come from `reporting_db/approvers.csv` with out-of-office backup routing.

**Audit.** `AppendOnlyAuditLog` records intake, enrichment, duplicate rejection, specialist review, approval, and rejection with actor, role, timestamp, and before/after payloads. Events cannot be updated or deleted.

## Reliability

- Stock client retries on 503 with backoff; exhausted retries surface `stock_api_unavailable` flags.
- Staleness: stock readings >24h and reporting export >36h relative to `POLICY_NOW`.
- Duplicates: same `rfq_id` and line signature within 24h → `status: duplicate`, `duplicate_of` set; no second approval request.
- Low extraction confidence (<0.85) is flagged before routing.
- API role checks on approve/reject (`X-Actor-Id` must match an assigned approver for the request).

## Production

### Deployment and integrations

Run the service on a container or VM **next to** Ridgeline’s SAP landscape. **There is no write path to SAP** in this repo: the service never holds SAP credentials and does not push approved quotes back to ERP (out of scope for the challenge).

| Integration | Direction | What ships today (`apps/api` bootstrap) |
|-------------|-----------|----------------------------------------|
| **Reporting snapshot** | Read-only | CSVs under `DATA_PACK_ROOT` (products, customers, contracts, approvers, `export_metadata.json`) loaded at process start |
| **Stock** | Read-only GET | `FileStockReadModel` (`stock_fixture.json`) by default, or `StockApiClient` when `STOCK_USE_HTTP=true` (timeout, batch 50, 503 retries) |
| **Draft intake** | Inbound | `POST /v1/drafts` from the drafting team |
| **Human workflow** | Inbound | `GET /v1/approvals`, `POST .../approve`, `POST .../reject` with `X-Actor-Id` / `X-Actor-Role` |
| **App state** | Writable (this service only) | In-memory `ApprovalRequestStore` + `AppendOnlyAuditLog` — **durable DB is the production target** (`DATABASE_URL` in `.env.example`, not wired in the MVP) |

Policy thresholds and routing flags are driven by **`config/approval-policy.yaml`** (mirrors `data-pack_platform/approval_rules.md`). Approver rosters and prices come from the reporting export, not from code.

### Architecture (diagram)

```mermaid
flowchart TB
    subgraph RIDGELINE["Ridgeline on-premises"]
        SAP[("SAP<br/>system of record")]
        EXP[["Nightly export<br/>02:00 snapshot"]]
        STK[["Stock API<br/>hourly, occasional 503"]]
    end

    subgraph SVC["Quote approvals service — read-only to SAP/reporting/stock; no SAP writes"]
        API["HTTP API<br/>/v1/drafts /v1/approvals /v1/audit"]
        CORE["Application layer<br/>enrich, price, route, audit"]
        STORE[("App store<br/>MVP: in-memory<br/>prod: DB per DATABASE_URL")]
    end

    DRAFT["Drafting service"]
    PEOPLE["Specialist / Manager / VP"]

    SAP -->|"read-only extract"| EXP
    EXP -->|"CSV load at startup"| CORE
    STK -->|"GET + timeout + retry"| CORE
    DRAFT -->|"POST /v1/drafts"| API
    API --> CORE
    CORE --> STORE
    PEOPLE -->|"list / approve / reject"| API
    STORE -.->|"pending queue"| PEOPLE
```

The diagram matches the implemented flow: reporting and stock are **inputs**, drafts enter through the **HTTP API**, domain logic runs in **application + domain packages**, and state/audit live in the **app store** (in-memory today).

### Monitoring and metrics

Operate with structured logs and a metrics backend (Datadog, Prometheus, CloudWatch, etc.). The **primary business SLA** is:

**Draft-to-decision latency** — time from the draft’s `created_at` (business time on the quote) to the first terminal audit event (`approval_granted` or `approval_rejected`), using `timestamp` on those `audit_events`. In production, compute this as a histogram per `required_tier` and customer region.

Supporting metrics aligned with this codebase:

- **Queue depth** — count of `listPendingApprovals()` by `status` (`pending_specialist`, `pending_regional`, `pending_vp`)
- **Enrichment health** — rate of `pre_routing_flags` by kind; reporting export age vs `reporting_staleness_hours`; stock `stock_api_unavailable` after retries
- **Stock client** — HTTP attempt count per enrichment, 503 retry count, timeout/504 rate (when `STOCK_USE_HTTP=true`)
- **Duplicates** — `duplicate_rejected` audit actions per hour
- **API** — `GET /health` for liveness; add `GET /ready` in production (snapshot loaded, stock reachable) — **not implemented in the MVP**

Audit timestamps are the source of truth for approval turnaround until a dedicated metrics table exists.

### Changing approval rules without a code release

**Thresholds and specialist pre-routing cutoffs** (confidence floor, discount tiers, $25k gate, staleness windows, duplicate 24h window) live in **`config/approval-policy.yaml`**. The running API loads this file **once at startup** (`loadApprovalPolicyFromFile` in `apps/api/src/bootstrap.ts`). Operations workflow:

1. Edit `approval-policy.yaml` (version-controlled; peer review like any policy change).
2. Run existing policy unit tests (`load-approval-policy.test.ts`, routing fixtures) in CI.
3. **Rolling restart** of API instances to pick up the file — no application binary rebuild required if only YAML changed.

**Approver roster, contract prices, and list prices** change when Ridgeline refreshes the **reporting CSV export** (still read-only); reload that snapshot on a schedule or on restart — same “config + restart” pattern as policy today.

**Not in MVP:** hot reload or an admin API to patch policy at runtime; that would be a small follow-on (file watcher or `POST /admin/reload-policy` behind auth).

### Two-week improvement roadmap (realistic)

| Week | Focus | Outcomes |
|------|--------|----------|
| **1 — Durable core** | Persistence and operability | Wire `DATABASE_URL` for approvals + append-only `audit_events`; survive restarts; idempotent `draft_id`; `GET /ready` (reporting age + stock probe); default `STOCK_USE_HTTP=true` in prod-like env; integration test on duplicate order edge case |
| **2 — Workflow and observability** | Complete sign-off path and SLAs | Specialist `decisions` with audited line/price patches and flag resolution; emit **draft-to-decision** latency from audit; optional nightly metrics job; policy reload via controlled restart documented in runbook; hardened auth (JWT/API keys) replacing header-only trust |

This keeps the current domain rules and stock retry behavior; it closes the gaps called out in tests and manual API demos without touching SAP or the reporting export write path.