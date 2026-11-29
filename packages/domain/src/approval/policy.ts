import type { CustomerRegion } from "../pricing/reporting.js";

/** Configurable thresholds (mirror `approval_rules.md`). */
export type ApprovalPolicyConfig = {
  readonly confidenceFloor: number;
  readonly stockStalenessHours: number;
  readonly reportingStalenessHours: number;
  readonly effectiveDiscountRegionalAbove: number;
  readonly effectiveDiscountVpAbove: number;
  readonly netTotalRegionalThreshold: number;
  readonly duplicateWindowHours: number;
};

export const DEFAULT_APPROVAL_POLICY: ApprovalPolicyConfig = {
  confidenceFloor: 0.85,
  stockStalenessHours: 24,
  reportingStalenessHours: 36,
  effectiveDiscountRegionalAbove: 0.15,
  effectiveDiscountVpAbove: 0.25,
  netTotalRegionalThreshold: 25_000,
  duplicateWindowHours: 24
};

export type ApprovalTier = "specialist_only" | "regional_manager" | "vp_sales";

export type PreRoutingFlagKind =
  | "low_confidence"
  | "expired_contract"
  | "out_of_stock"
  | "stock_not_found"
  | "stock_api_unavailable"
  | "stale_stock"
  | "stale_reporting_export";

export type PreRoutingFlag = {
  readonly kind: PreRoutingFlagKind;
  readonly line?: number;
  readonly part_number?: string;
  readonly message?: string;
};

export type RequiredApproverSlot = {
  readonly tier: ApprovalTier;
  readonly approver_id: string;
  readonly role: string;
  readonly region: CustomerRegion | "ALL";
  readonly routed_via_backup: boolean;
};