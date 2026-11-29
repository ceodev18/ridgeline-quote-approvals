import type {
  ApprovalPolicyConfig,
  ApprovalTier,
  Approver,
  CustomerRegion,
  DraftQuote,
  PreRoutingFlag,
  QuotePricingTotals,
  StockItem
} from "@ridgeline/domain";
import { roundMoney } from "@ridgeline/domain";
import {
  createDataPackReaders,
  loadApprovalPolicyFromFile
} from "@ridgeline/infrastructure";

import { enrichDraftQuoteFromStockLookup } from "../enrichment/enrich-draft-quote.js";
import { routeApproval } from "./route-approval.js";
import { ApprovalRequestStore } from "../submission/approval-request-store.js";
import { createApprovalRequestForDraft } from "../submission/create-approval-request.js";

export type RoutingResultStatus =
  | "specialist_only"
  | "approver_required"
  | "duplicate";

export type SpecialistReviewFlagOutput = {
  readonly line?: number;
  readonly reason: string;
};

/** One row in challenge `outputs/routing_results.json` (root is an array of these). */
export type RoutingResultEntry = {
  readonly draft_id: string;
  readonly status: RoutingResultStatus;
  readonly net_total: number;
  readonly effective_discount_pct: number;
  readonly approver_id: string | null;
  readonly specialist_review_flags: readonly SpecialistReviewFlagOutput[];
  readonly duplicate_of: string | null;
};

export type BuildRoutingResultsInput = {
  readonly dataPackRoot: string;
  readonly policyFile: string;
  readonly policyNowIso: string;
  readonly policy?: ApprovalPolicyConfig;
  readonly stockLookup?: (partNumber: string) => Promise<StockItem | null>;
};

function reasonForPreRoutingFlag(
  flag: PreRoutingFlag,
  draft: DraftQuote
): string {
  switch (flag.kind) {
    case "low_confidence": {
      const line = draft.lines.find((entry) => entry.line === flag.line);
      const confidence = line?.extraction_confidence ?? 0;
      return `extraction confidence ${confidence.toFixed(2)}`;
    }
    case "stock_not_found":
      return "part not found in stock API";
    case "stale_stock":
      return "stale stock reading (> 24h old)";
    case "out_of_stock":
      return "out of stock across all warehouses";
    case "expired_contract":
      return "contract price expired";
    case "stale_reporting_export":
      return "stale reporting export (> 36h old)";
    case "stock_api_unavailable":
      return "stock API unavailable after retries";
    default: {
      const exhaustive: never = flag.kind;
      return exhaustive;
    }
  }
}

function toSpecialistReviewFlags(
  flags: readonly PreRoutingFlag[],
  draft: DraftQuote
): SpecialistReviewFlagOutput[] {
  return flags.map((flag) => ({
    ...(flag.line !== undefined ? { line: flag.line } : {}),
    reason: reasonForPreRoutingFlag(flag, draft)
  }));
}

function effectiveDiscountPercent(effectiveDiscountRatio: number): number {
  return roundMoney(effectiveDiscountRatio * 100);
}

function statusFromSubmission(
  duplicateOf: string | null,
  additionalTier: ApprovalTier
): RoutingResultStatus {
  if (duplicateOf !== null) {
    return "duplicate";
  }
  if (additionalTier === "specialist_only") {
    return "specialist_only";
  }
  return "approver_required";
}

function approverIdForChallengeOutput(
  status: RoutingResultStatus,
  slots: readonly { readonly approver_id: string }[]
): string | null {
  if (status !== "approver_required") {
    return null;
  }
  return slots[1]?.approver_id ?? null;
}

export async function buildRoutingResultsDocument(
  input: BuildRoutingResultsInput
): Promise<readonly RoutingResultEntry[]> {
  const policy =
    input.policy ?? (await loadApprovalPolicyFromFile(input.policyFile));
  const readers = createDataPackReaders(input.dataPackRoot);
  const [snapshot, drafts] = await Promise.all([
    readers.reporting.load(),
    readers.drafts.loadAll()
  ]);

  const store = new ApprovalRequestStore();
  const stockLookup =
    input.stockLookup ?? ((part) => readers.stock.getByPartNumber(part));

  const routing_results: RoutingResultEntry[] = [];

  for (const draft of drafts) {
    const customer = snapshot.customers.find(
      (c) => c.customer_id === draft.customer_id
    );
    if (customer === undefined) {
      throw new Error(`unknown customer ${draft.customer_id} for ${draft.draft_id}`);
    }

    const enrichment = await enrichDraftQuoteFromStockLookup({
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      reportingExportedAt: snapshot.metadata.exported_at,
      policyNowIso: input.policyNowIso,
      policy,
      stockLookup
    });

    const submission = createApprovalRequestForDraft({
      draft,
      pricing: enrichment.pricing,
      pre_routing_flags: enrichment.pre_routing_flags,
      customerRegion: customer.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: input.policyNowIso,
      store
    });

    const routing = routeApproval({
      draft,
      pricing: enrichment.pricing,
      customerRegion: customer.region,
      approvers: snapshot.approvers,
      policy,
      policyNowIso: input.policyNowIso
    });

    const status = statusFromSubmission(
      submission.duplicate_of,
      routing.additional_tier
    );
    const approver_id = approverIdForChallengeOutput(status, routing.slots);

    routing_results.push({
      draft_id: draft.draft_id,
      status,
      net_total: roundMoney(enrichment.pricing.net_total),
      effective_discount_pct: effectiveDiscountPercent(
        enrichment.pricing.effective_discount
      ),
      approver_id,
      specialist_review_flags: toSpecialistReviewFlags(
        enrichment.pre_routing_flags,
        draft
      ),
      duplicate_of: submission.duplicate_of
    });
  }

  return routing_results;
}

export function challengeApproverIdForRouting(
  additionalTier: ApprovalTier,
  slots: readonly { readonly approver_id: string }[]
): string | null {
  if (additionalTier === "specialist_only") {
    return null;
  }
  return slots[1]?.approver_id ?? null;
}

export function approverIdsForDraftRouting(
  draft: DraftQuote,
  pricing: QuotePricingTotals,
  customerRegion: CustomerRegion,
  approvers: readonly Approver[],
  policy: ApprovalPolicyConfig,
  policyNowIso: string
): readonly string[] {
  const routing = routeApproval({
    draft,
    pricing,
    customerRegion,
    approvers,
    policy,
    policyNowIso
  });
  return routing.slots.map((slot) => slot.approver_id);
}