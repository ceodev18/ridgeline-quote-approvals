import * as path from "node:path";

import type { ApprovalTier } from "@ridgeline/domain";
import {
  createDataPackReaders,
  loadApprovalPolicyFromFile
} from "@ridgeline/infrastructure";

import { enrichDraftQuoteFromStockLookup } from "../enrichment/enrich-draft-quote.js";
import { routeApproval } from "../routing/route-approval.js";

const DATA_PACK_ROOT = path.resolve(process.cwd(), "data-pack_platform");
const POLICY_FILE = path.resolve(process.cwd(), "config/approval-policy.yaml");
const POLICY_NOW = "2026-10-12T09:30:00-05:00";

type RoutingExpectation = {
  readonly additional_tier: ApprovalTier;
  readonly specialist_id: string;
  readonly escalated_id?: string;
  readonly escalated_via_backup?: boolean;
};

const EXPECTATIONS: Record<string, RoutingExpectation> = {
  "DQ-24101": { additional_tier: "specialist_only", specialist_id: "S01" },
  "DQ-24102": {
    additional_tier: "regional_manager",
    specialist_id: "S02",
    escalated_id: "U01"
  },
  "DQ-24103": {
    additional_tier: "vp_sales",
    specialist_id: "S01",
    escalated_id: "U05"
  },
  "DQ-24104": {
    additional_tier: "vp_sales",
    specialist_id: "S03",
    escalated_id: "U05"
  },
  "DQ-24105": { additional_tier: "specialist_only", specialist_id: "S02" },
  "DQ-24106": {
    additional_tier: "regional_manager",
    specialist_id: "S03",
    escalated_id: "U04",
    escalated_via_backup: true
  },
  "DQ-24107": {
    additional_tier: "regional_manager",
    specialist_id: "S01",
    escalated_id: "U01"
  },
  "DQ-24108": { additional_tier: "specialist_only", specialist_id: "S02" },
  "DQ-24109": {
    additional_tier: "regional_manager",
    specialist_id: "S03",
    escalated_id: "U04",
    escalated_via_backup: true
  },
  "DQ-24110": {
    additional_tier: "regional_manager",
    specialist_id: "S02",
    escalated_id: "U01"
  }
};

describe("approval routing from approval-policy.yaml + real approvers", () => {
  const readers = createDataPackReaders(DATA_PACK_ROOT);

  it.each(Object.keys(EXPECTATIONS))("routes %s", async (draftId) => {
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    const [snapshot, drafts] = await Promise.all([
      readers.reporting.load(),
      readers.drafts.loadAll()
    ]);
    const draft = drafts.find((d) => d.draft_id === draftId);
    expect(draft).toBeDefined();

    const customer = snapshot.customers.find((c) => c.customer_id === draft!.customer_id);
    expect(customer).toBeDefined();

    const enrichment = await enrichDraftQuoteFromStockLookup({
      draft: draft!,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      reportingExportedAt: snapshot.metadata.exported_at,
      policyNowIso: POLICY_NOW,
      policy,
      stockLookup: (part) => readers.stock.getByPartNumber(part)
    });

    const routing = routeApproval({
      draft: draft!,
      pricing: enrichment.pricing,
      customerRegion: customer!.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: POLICY_NOW
    });

    const expected = EXPECTATIONS[draftId]!;
    expect(routing.additional_tier).toBe(expected.additional_tier);
    expect(routing.slots[0]?.approver_id).toBe(expected.specialist_id);

    if (expected.escalated_id !== undefined) {
      expect(routing.slots[1]?.approver_id).toBe(expected.escalated_id);
      expect(routing.slots[1]?.routed_via_backup).toBe(
        expected.escalated_via_backup ?? false
      );
    } else {
      expect(routing.slots).toHaveLength(1);
    }
  });

  it("loads thresholds from approval-policy.yaml", async () => {
    const policy = await loadApprovalPolicyFromFile(POLICY_FILE);
    expect(policy.effectiveDiscountVpAbove).toBe(0.25);
    expect(policy.netTotalRegionalThreshold).toBe(25_000);
  });
});