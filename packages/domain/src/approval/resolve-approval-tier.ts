import type { QuotePricingTotals } from "../pricing/reporting.js";
import type { ApprovalPolicyConfig, ApprovalTier } from "./policy.js";

/** Highest additional tier after specialist review (rules 6–7). */
export function resolveAdditionalApprovalTier(
  pricing: Pick<QuotePricingTotals, "effective_discount" | "net_total">,
  policy: ApprovalPolicyConfig
): ApprovalTier {
  if (pricing.effective_discount > policy.effectiveDiscountVpAbove) {
    return "vp_sales";
  }
  if (
    pricing.effective_discount > policy.effectiveDiscountRegionalAbove ||
    pricing.net_total >= policy.netTotalRegionalThreshold
  ) {
    return "regional_manager";
  }
  return "specialist_only";
}