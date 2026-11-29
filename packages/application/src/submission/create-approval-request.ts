import {
  findDuplicateOriginalDraft,
  type ApprovalPolicyConfig,
  type ApprovalRequest,
  type Approver,
  type CustomerRegion,
  type DraftQuote,
  type DraftSubmissionResult,
  type PreRoutingFlag,
  type QuotePricingTotals
} from "@ridgeline/domain";

import { routeApproval } from "../routing/route-approval.js";
import type { ApprovalRequestStore } from "./approval-request-store.js";

export type CreateApprovalRequestInput = {
  readonly draft: DraftQuote;
  readonly pricing: QuotePricingTotals;
  readonly pre_routing_flags: readonly PreRoutingFlag[];
  readonly customerRegion: CustomerRegion;
  readonly approvers: readonly Approver[];
  readonly policy: ApprovalPolicyConfig;
  readonly policyNowIso: string;
  readonly store: ApprovalRequestStore;
};

function buildApprovalRequest(
  draft: DraftQuote,
  pricing: QuotePricingTotals,
  preRoutingFlags: readonly PreRoutingFlag[],
  policyNowIso: string
): ApprovalRequest {
  return {
    id: `AR-${draft.draft_id}`,
    draft,
    status: "pending_specialist",
    pre_routing_flags: preRoutingFlags,
    required_tier: "specialist_only",
    required_approvers: [],
    pricing,
    created_at: policyNowIso,
    updated_at: policyNowIso
  };
}

export function createApprovalRequestForDraft(
  input: CreateApprovalRequestInput
): DraftSubmissionResult {
  const { draft, store, policy } = input;

  const existing = store.getByDraftId(draft.draft_id);
  if (existing !== undefined) {
    return {
      draft_id: draft.draft_id,
      duplicate_of: null,
      approval_request: existing,
      outcome: "idempotent_replay"
    };
  }

  const duplicate = findDuplicateOriginalDraft(
    draft,
    store.getReceivedDrafts(),
    policy.duplicateWindowHours
  );

  if (duplicate.is_duplicate) {
    store.recordReceivedDuplicate(draft);
    return {
      draft_id: draft.draft_id,
      duplicate_of: duplicate.duplicate_of,
      approval_request: null,
      outcome: "duplicate_rejected"
    };
  }

  const routing = routeApproval({
    draft,
    pricing: input.pricing,
    customerRegion: input.customerRegion,
    approvers: input.approvers,
    policy: input.policy,
    policyNowIso: input.policyNowIso
  });

  const request: ApprovalRequest = {
    ...buildApprovalRequest(
      draft,
      input.pricing,
      input.pre_routing_flags,
      input.policyNowIso
    ),
    required_tier: routing.additional_tier,
    required_approvers: routing.slots
  };

  store.save(request, draft);

  return {
    draft_id: draft.draft_id,
    duplicate_of: null,
    approval_request: request,
    outcome: "created"
  };
}