import * as path from "node:path";

import { createDataPackReaders, loadApprovalPolicyFromFile } from "@ridgeline/infrastructure";

import { enrichDraftQuoteFromStockLookup } from "../enrichment/enrich-draft-quote.js";
import { ApprovalRequestStore } from "../submission/approval-request-store.js";
import { createApprovalRequestForDraft } from "../submission/create-approval-request.js";

const DATA_PACK_ROOT = path.resolve(process.cwd(), "data-pack_platform");
const POLICY_FILE = path.resolve(process.cwd(), "config/approval-policy.yaml");
const POLICY_NOW = "2026-10-12T09:30:00-05:00";

async function submitAllDraftsInOrder(store: ApprovalRequestStore) {
  const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
  const readers = createDataPackReaders(DATA_PACK_ROOT);
  const [snapshot, drafts] = await Promise.all([
    readers.reporting.load(),
    readers.drafts.loadAll()
  ]);

  const sorted = [...drafts].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
  );

  const results = [];
  for (const draft of sorted) {
    const customer = snapshot.customers.find(
      (c) => c.customer_id === draft.customer_id
    )!;
    const enrichment = await enrichDraftQuoteFromStockLookup({
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      reportingExportedAt: snapshot.metadata.exported_at,
      policyNowIso: POLICY_NOW,
      policy,
      stockLookup: (part) => readers.stock.getByPartNumber(part)
    });

    results.push(
      createApprovalRequestForDraft({
        draft,
        pricing: enrichment.pricing,
        pre_routing_flags: enrichment.pre_routing_flags,
        customerRegion: customer.region,
        approvers: snapshot.approvers,
        policy,
        policyNowIso: POLICY_NOW,
        store
      })
    );
  }
  return results;
}

describe("duplicate detection and idempotency (real data pack)", () => {
  it("rejects DQ-24110 as duplicate of DQ-24102 with no second approval request", async () => {
    const store = new ApprovalRequestStore();
    const results = await submitAllDraftsInOrder(store);

    const original = results.find((r) => r.draft_id === "DQ-24102");
    const dupe = results.find((r) => r.draft_id === "DQ-24110");

    expect(original?.outcome).toBe("created");
    expect(original?.approval_request?.id).toBe("AR-DQ-24102");
    expect(dupe).toMatchObject({
      outcome: "duplicate_rejected",
      duplicate_of: "DQ-24102",
      approval_request: null
    });
    expect(store.getByDraftId("DQ-24110")).toBeUndefined();
    expect(store.getByDraftId("DQ-24102")).toBeDefined();
  });

  it("creates approval requests for non-duplicate drafts", async () => {
    const store = new ApprovalRequestStore();
    const results = await submitAllDraftsInOrder(store);

    const created = results.filter((r) => r.outcome === "created");
    expect(created).toHaveLength(9);
    expect(results.filter((r) => r.outcome === "duplicate_rejected")).toHaveLength(1);
  });

  it("replays the same draft_id idempotently without a new approval request", async () => {
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    const readers = createDataPackReaders(DATA_PACK_ROOT);
    const [snapshot, drafts] = await Promise.all([
      readers.reporting.load(),
      readers.drafts.loadAll()
    ]);
    const draft = drafts.find((d) => d.draft_id === "DQ-24101")!;
    const customer = snapshot.customers.find(
      (c) => c.customer_id === draft.customer_id
    )!;
    const store = new ApprovalRequestStore();

    const enrichment = await enrichDraftQuoteFromStockLookup({
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      reportingExportedAt: snapshot.metadata.exported_at,
      policyNowIso: POLICY_NOW,
      policy,
      stockLookup: (part) => readers.stock.getByPartNumber(part)
    });

    const baseInput = {
      draft,
      pricing: enrichment.pricing,
      pre_routing_flags: enrichment.pre_routing_flags,
      customerRegion: customer.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: POLICY_NOW,
      store
    };

    const first = createApprovalRequestForDraft(baseInput);
    const second = createApprovalRequestForDraft(baseInput);

    expect(first.outcome).toBe("created");
    expect(second.outcome).toBe("idempotent_replay");
    expect(second.approval_request?.id).toBe(first.approval_request?.id);
    expect(store.getByDraftId("DQ-24101")).toBe(first.approval_request);
  });
});