# Ridgeline Quote Approvals

FDE technical challenge — quote pricing, approval routing, and audit for Ridgeline Industrial Supply.

**Challenge scope:** The shipped API uses **in-memory** `ApprovalRequestStore` and `AppendOnlyAuditLog` (no durable database wired to `DATABASE_URL` yet). Data is lost on process restart; duplicate detection only sees drafts ingested in that same running instance. Reporting and stock inputs are **read-only**; there is **no SAP write path**. Production deployment would swap the in-memory store for a real database, add `GET /ready`, and harden auth — see **Production** below.

## Repository

https://github.com/ceodev18/ridgeline-quote-approvals

Monorepo (`apps/api`, `packages/domain`, `packages/application`, `packages/infrastructure`, `packages/shared`). Read-only fixtures live in `data-pack_platform/` (do not modify).

## How to Run

Requires **Node 20+** and `pnpm`.

```bash
pnpm install
pnpm run build
```

**Process all 10 sample drafts** (enrich, price, route, dedupe; writes challenge deliverable):

```bash
pnpm run generate:routing-results
# → outputs/routing_results.json (10 rows, fixture order DQ-24101 … DQ-24110)
```

**Start the HTTP API** (default port 3000; in-memory store and audit):

```bash
pnpm run start:api
curl -s http://localhost:3000/health
```

Optional live stock upstream (otherwise `stock_fixture.json` via `FileStockReadModel`):

```bash
python3 data-pack_platform/mock_stock_api.py   # port 8080; set STOCK_USE_HTTP=true to use HTTP client
```

**Run tests** (and optional typecheck):

```bash
pnpm test
pnpm run typecheck
```

Ingest a single draft via API (body = one draft object from `draft_quotes.json`):

```bash
curl -X POST http://localhost:3000/v1/drafts \
  -H 'Content-Type: application/json' \
  -d "$(jq -c '.drafts[] | select(.draft_id=="DQ-24101")' data-pack_platform/draft_quotes.json)"
```

Approve / list (requires `X-Actor-Id` and `X-Actor-Role` matching an assigned approver):

```bash
curl -s http://localhost:3000/v1/approvals
curl -X POST http://localhost:3000/v1/approvals/AR-DQ-24101/approve \
  -H 'X-Actor-Id: S01' -H 'X-Actor-Role: quote_specialist'
curl -s http://localhost:3000/v1/audit/AR-DQ-24101
```

Configuration is environment-based. See `.env.example` (`DATA_PACK_ROOT`, `POLICY_NOW`, `STOCK_API_BASE_URL`, `STOCK_USE_HTTP`, `PORT`, `DATABASE_URL`).

## Approach

**Pricing.** Lines use contract price when valid on the reference date (`POLICY_NOW`), otherwise list price. Expired contracts fall back to list and flag the line. Header `proposed_discount_pct` applies on top of resolved line prices. **Effective discount** = `1 - (net total / list total)` drives approval tiers (not the proposed % alone).

**Stock.** Parts are resolved via `stock_fixture.json` by default (`FileStockReadModel`) or via `StockApiClient` when `STOCK_USE_HTTP=true` (timeout, batch max 50, 503 retries with backoff). Missing, empty, stale, or unavailable stock becomes **specialist review flags**; quotes still price and route.

**Routing.** Thresholds are read from `config/approval-policy.yaml` (mirrors `data-pack_platform/approval_rules.md`). VP (>25% effective discount) beats regional (>15% or net ≥ $25k); specialist-only otherwise. Approvers come from `reporting_db/approvers.csv` with out-of-office backup routing on the policy date.

**Audit.** `AppendOnlyAuditLog` (in-memory) records draft ingest, enrichment summary, duplicate rejection, approval request creation, specialist review, approval grant, and rejection — each with actor, role, timestamp, and JSON before/after where applicable. Append rejects duplicate event IDs; there is no update/delete API on the log.

**Workflow API.** `POST /v1/drafts`, `GET /v1/approvals`, `POST /v1/approvals/:id/approve`, `POST /v1/approvals/:id/reject`, `GET /v1/audit/:entityId`. Quotes with pre-routing flags stay in specialist review until flags are cleared — **line edits and flag resolution are not implemented** in this challenge build.

## Reliability

- Stock client retries on **503** (`retry_after_seconds` + exponential backoff); exhausted retries set lookup state `unavailable` and `stock_api_unavailable` pre-routing flags.
- Staleness flags when stock `as_of` is >24h or reporting `exported_at` is >36h relative to `POLICY_NOW` (from `approval-policy.yaml`).
- Duplicates: same `rfq_id` and sorted line fingerprint (part, qty, unit) within 24h → no second approval request; `duplicate_rejected` audit when detected against **already-received** drafts in the in-memory store (ingest order matters).
- Low extraction confidence (< `confidence_floor` in policy YAML) is flagged before routing.
- Approve/reject: role must match pending status; actor id must appear in `required_approvers` (`X-Actor-Id`, `X-Actor-Role`).
- **Trade-off:** No persistence across API restarts; no `GET /ready` endpoint in the current API.

## Production

### Deployment and integrations

Run the service on a container or VM **next to** Ridgeline’s SAP landscape. **There is no write path to SAP** in this repo: the service never holds SAP credentials and does not push approved quotes back to ERP (out of scope for the challenge).

| Integration | Direction | What ships today (`apps/api` bootstrap) |
|-------------|-----------|----------------------------------------|
| **Reporting snapshot** | Read-only | CSVs under `DATA_PACK_ROOT` (products, customers, contracts, approvers, `export_metadata.json`) loaded at process start |
| **Stock** | Read-only GET | `FileStockReadModel` (`stock_fixture.json`) by default, or `StockApiClient` when `STOCK_USE_HTTP=true` (timeout, batch 50, 503 retries) |
| **Draft intake** | Inbound | `POST /v1/drafts` from the drafting team |
| **Human workflow** | Inbound | `GET /v1/approvals`, `POST .../approve`, `POST .../reject` with `X-Actor-Id` / `X-Actor-Role` |
| **App state** | Writable (this service only) | **In-memory** `ApprovalRequestStore` + `AppendOnlyAuditLog` — `DATABASE_URL` in `.env.example` is the intended production target, **not connected in this challenge build** |

Policy thresholds and routing flags are driven by **`config/approval-policy.yaml`**. Approver rosters and prices come from the reporting export, not from application code.

**Production trade-offs of the challenge build:** fast to run and test, but unsuitable for multi-instance deploy without shared storage; audit and approvals do not survive restarts; auth is header-based trust only (no JWT/API keys).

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
        STORE[("App store<br/>challenge: in-memory<br/>target: DB per DATABASE_URL")]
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

The diagram matches the implemented flow: reporting and stock are **inputs**, drafts enter through the **HTTP API**, domain logic runs in **application + domain packages**, and state/audit live in the **in-memory app store** today.

### Monitoring and metrics

The **primary business SLA** to track in production:

**Draft-to-decision latency** — time from the draft’s `created_at` to the first terminal audit event (`approval_granted` or `approval_rejected`) on that approval request. Today this can be computed offline from `GET /v1/audit/:entityId` and the embedded draft; a metrics pipeline would histogram it by `required_tier` and customer region.

Supporting metrics aligned with **implemented** behavior:

- **Queue depth** — `listPendingApprovals()` counts by `status` (`pending_specialist`, `pending_regional`, `pending_vp`)
- **Enrichment health** — `pre_routing_flags` by kind; reporting export age vs `reporting_staleness_hours`; `stock_api_unavailable` after retries
- **Stock client** — HTTP attempts and 503 retries per enrichment when `STOCK_USE_HTTP=true`
- **Duplicates** — `duplicate_rejected` audit actions
- **Liveness** — `GET /health` returns `{"status":"ok"}` (**`GET /ready` is not implemented**)

### Changing approval rules without a code release

**Thresholds and specialist pre-routing cutoffs** live in **`config/approval-policy.yaml`**. The API loads this file **once at startup** (`loadApprovalPolicyFromFile` in `apps/api/src/bootstrap.ts`):

1. Edit `approval-policy.yaml` (version-controlled).
2. Run policy and routing tests in CI (`load-approval-policy.test.ts`, fixture tests).
3. **Rolling restart** of API instances — no binary rebuild required for YAML-only changes.

**Approver roster, contract prices, and list prices** change with a refreshed **reporting CSV export** (read-only ingest); reload on restart or scheduled job — same pattern as today.

**Not implemented:** hot reload or admin API for policy at runtime.

### Two-week improvement roadmap (realistic)

| Week | Focus | Outcomes |
|------|--------|----------|
| **1 — Durable core** | Persistence and operability | Wire `DATABASE_URL` for approvals + append-only `audit_events`; survive restarts; idempotent `draft_id`; `GET /ready` (reporting age + stock probe); `STOCK_USE_HTTP=true` in prod-like env; integration test on duplicate order edge case |
| **2 — Workflow and observability** | Complete sign-off path and SLAs | Specialist decisions with audited line/price patches and flag resolution; draft-to-decision latency from audit; hardened auth (JWT/API keys); policy reload runbook |

Roadmap items are **follow-on work**; they do not change current domain rules or stock retry behavior and still avoid any SAP or reporting-export write path.