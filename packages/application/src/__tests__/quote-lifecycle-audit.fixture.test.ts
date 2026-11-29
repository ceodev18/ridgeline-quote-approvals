import * as path from "node:path";

import { stockLookupStateFromNullableItem } from "@ridgeline/domain";
import {
  AppendOnlyAuditLog,
  createDataPackReaders,
  loadApprovalPolicyFromFile
} from "@ridgeline/infrastructure";

import {
  recordApprovalGrant,
  recordApprovalRejection,
  recordSpecialistReview
} from "../audit/approval-decisions.js";
import { processDraftWithAudit } from "../audit/process-draft-with-audit.js";
import { ApprovalRequestStore } from "../submission/approval-request-store.js";

const DATA_PACK_ROOT = path.resolve(process.cwd(), "data-pack_platform");
const POLICY_FILE = path.resolve(process.cwd(), "config/approval-policy.yaml");
const POLICY_NOW = "2026-10-12T09:30:00-05:00";

async function buildStockMap(
  readers: ReturnType<typeof createDataPackReaders>,
  draftId: string
) {
  const drafts = await readers.drafts.loadAll();
  const draft = drafts.find((d) => d.draft_id === draftId)!;
  const parts = [...new Set(draft.lines.map((l) => l.part_number))];
  const map = new Map();
  for (const part of parts) {
    map.set(part, stockLookupStateFromNullableItem(await readers.stock.getByPartNumber(part)));
  }
  return map;
}

describe("quote lifecycle audit (fixture)", () => {
  it("records ingest, enrich, and approval_request_created for DQ-24101", async () => {
    const audit = new AppendOnlyAuditLog();
    const store = new ApprovalRequestStore();
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    const readers = createDataPackReaders(DATA_PACK_ROOT);
    const snapshot = await readers.reporting.load();
    const draft = (await readers.drafts.loadAll()).find((d) => d.draft_id === "DQ-24101")!;
    const customer = snapshot.customers.find((c) => c.customer_id === draft.customer_id)!;

    await processDraftWithAudit({
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      stockByPart: await buildStockMap(readers, "DQ-24101"),
      reportingExportedAt: snapshot.metadata.exported_at,
      customerRegion: customer.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: POLICY_NOW,
      store,
      audit
    });

    const actions = audit.getByEntityId("DQ-24101").map((e) => e.action);
    expect(actions).toEqual(["draft_ingested", "enrichment_completed"]);

    const requestEvents = audit.getByEntityId("AR-DQ-24101");
    expect(requestEvents.some((e) => e.action === "approval_request_created")).toBe(true);
  });

  it("records duplicate_rejected for DQ-24110 with duplicate_of DQ-24102", async () => {
    const audit = new AppendOnlyAuditLog();
    const store = new ApprovalRequestStore();
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    const readers = createDataPackReaders(DATA_PACK_ROOT);
    const snapshot = await readers.reporting.load();
    const drafts = [...(await readers.drafts.loadAll())].sort(
      (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
    );

    for (const draft of drafts) {
      const customer = snapshot.customers.find((c) => c.customer_id === draft.customer_id)!;
      await processDraftWithAudit({
        draft,
        catalog: {
          products: snapshot.products,
          contractPrices: snapshot.contractPrices
        },
        stockByPart: await buildStockMap(readers, draft.draft_id),
        reportingExportedAt: snapshot.metadata.exported_at,
        customerRegion: customer.region,
        approvers: snapshot.approvers,
        policy,
        policyNowIso: POLICY_NOW,
        store,
        audit
      });
    }

    const dupeEvent = audit
      .getByEntityId("DQ-24110")
      .find((e) => e.action === "duplicate_rejected");
    expect(dupeEvent?.after).toMatchObject({
      duplicate_of: "DQ-24102",
      approval_request_id: null
    });
    expect(audit.getByEntityId("AR-DQ-24110")).toHaveLength(0);
  });

  it("records specialist review, approval, rejection and status changes", async () => {
    const audit = new AppendOnlyAuditLog();
    const store = new ApprovalRequestStore();
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    const readers = createDataPackReaders(DATA_PACK_ROOT);
    const snapshot = await readers.reporting.load();
    const draft = (await readers.drafts.loadAll()).find((d) => d.draft_id === "DQ-24102")!;
    const customer = snapshot.customers.find((c) => c.customer_id === draft.customer_id)!;

    await processDraftWithAudit({
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      stockByPart: await buildStockMap(readers, "DQ-24102"),
      reportingExportedAt: snapshot.metadata.exported_at,
      customerRegion: customer.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: POLICY_NOW,
      store,
      audit
    });

    await recordSpecialistReview(store, audit, {
      draftId: "DQ-24102",
      actor_id: "S02",
      actor_role: "quote_specialist",
      timestamp: POLICY_NOW,
      notes: "reviewed"
    });

    await recordApprovalRejection(store, audit, {
      draftId: "DQ-24102",
      actor_id: "U01",
      actor_role: "regional_manager",
      timestamp: POLICY_NOW,
      reason: "discount too high"
    });

    const actions = audit.getByEntityId("AR-DQ-24102").map((e) => e.action);
    expect(actions).toContain("approval_request_created");
    expect(actions).toContain("specialist_review_recorded");
    expect(actions).toContain("approval_rejected");
    expect(actions).toContain("status_changed");
    expect(actions.filter((a) => a === "status_changed").length).toBeGreaterThanOrEqual(1);

    const auditGrant = new AppendOnlyAuditLog();
    const storeGrant = new ApprovalRequestStore();
    const draftGrant = (await readers.drafts.loadAll()).find((d) => d.draft_id === "DQ-24101")!;
    const customerGrant = snapshot.customers.find(
      (c) => c.customer_id === draftGrant.customer_id
    )!;
    await processDraftWithAudit({
      draft: draftGrant,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      stockByPart: await buildStockMap(readers, "DQ-24101"),
      reportingExportedAt: snapshot.metadata.exported_at,
      customerRegion: customerGrant.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: POLICY_NOW,
      store: storeGrant,
      audit: auditGrant
    });
    await recordApprovalGrant(storeGrant, auditGrant, {
      draftId: "DQ-24101",
      actor_id: "S01",
      actor_role: "quote_specialist",
      timestamp: POLICY_NOW
    });
    expect(
      auditGrant.getByEntityId("AR-DQ-24101").some((e) => e.action === "approval_granted")
    ).toBe(true);
  });

  it("does not duplicate audit entries on idempotent resubmit", async () => {
    const audit = new AppendOnlyAuditLog();
    const store = new ApprovalRequestStore();
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    const readers = createDataPackReaders(DATA_PACK_ROOT);
    const snapshot = await readers.reporting.load();
    const draft = (await readers.drafts.loadAll()).find((d) => d.draft_id === "DQ-24101")!;
    const customer = snapshot.customers.find((c) => c.customer_id === draft.customer_id)!;

    const input = {
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      stockByPart: await buildStockMap(readers, "DQ-24101"),
      reportingExportedAt: snapshot.metadata.exported_at,
      customerRegion: customer.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: POLICY_NOW,
      store,
      audit
    };

    await processDraftWithAudit(input);
    const countAfterFirst = audit.getAll().length;
    await processDraftWithAudit(input);
    expect(audit.getAll().length).toBe(countAfterFirst);
  });
});