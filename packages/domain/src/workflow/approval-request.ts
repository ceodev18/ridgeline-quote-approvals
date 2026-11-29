import type { ApprovalTier, PreRoutingFlag, RequiredApproverSlot } from "../approval/policy.js";
import type { QuotePricingTotals } from "../pricing/reporting.js";
import type { DraftQuote } from "../quote/draft-quote.js";

export type ApprovalRequestId = string;

export type ApprovalRequestStatus =
  | "pending_specialist"
  | "pending_regional"
  | "pending_vp"
  | "approved"
  | "rejected"
  | "duplicate_rejected";

export type ApprovalRequest = {
  readonly id: ApprovalRequestId;
  readonly draft: DraftQuote;
  readonly status: ApprovalRequestStatus;
  readonly pre_routing_flags: readonly PreRoutingFlag[];
  readonly required_tier: ApprovalTier;
  readonly required_approvers: readonly RequiredApproverSlot[];
  readonly pricing: QuotePricingTotals | null;
  readonly created_at: string;
  readonly updated_at: string;
};

export type ApprovalDecisionType = "approve" | "reject" | "request_changes";

export type ApprovalDecision = {
  readonly approval_request_id: ApprovalRequestId;
  readonly actor_id: string;
  readonly decision: ApprovalDecisionType;
  readonly comment?: string;
  readonly recorded_at: string;
};