import {
  assignApprovers,
  resolveAdditionalApprovalTier,
  type ApprovalAssignment,
  type ApprovalPolicyConfig,
  type Approver,
  type CustomerRegion,
  type DraftQuote,
  type QuotePricingTotals
} from "@ridgeline/domain";
import { policyDateFromIso } from "@ridgeline/domain";

export type RouteApprovalInput = {
  readonly draft: DraftQuote;
  readonly pricing: QuotePricingTotals;
  readonly customerRegion: CustomerRegion;
  readonly approvers: readonly Approver[];
  readonly policy: ApprovalPolicyConfig;
  readonly policyNowIso: string;
};

/** Approval tier + assignees only — independent of pre-routing flags. */
export function routeApproval(input: RouteApprovalInput): ApprovalAssignment {
  const additionalTier = resolveAdditionalApprovalTier(input.pricing, input.policy);
  const policyDate = policyDateFromIso(input.policyNowIso);

  return assignApprovers({
    draft: input.draft,
    customerRegion: input.customerRegion,
    additionalTier,
    approvers: input.approvers,
    policyDate
  });
}