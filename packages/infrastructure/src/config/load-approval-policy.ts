import { readFile } from "node:fs/promises";
import * as path from "node:path";

import { DEFAULT_APPROVAL_POLICY, type ApprovalPolicyConfig } from "@ridgeline/domain";
import { parse as parseYaml } from "yaml";

type ApprovalPolicyYaml = {
  readonly version?: number;
  readonly thresholds?: {
    readonly confidence_floor?: number;
    readonly stock_staleness_hours?: number;
    readonly reporting_staleness_hours?: number;
    readonly effective_discount_regional_above?: number;
    readonly effective_discount_vp_above?: number;
    readonly net_total_regional_threshold?: number;
    readonly duplicate_window_hours?: number;
  };
};

export async function loadApprovalPolicyFromFile(
  policyFilePath: string
): Promise<ApprovalPolicyConfig> {
  const absolute = path.resolve(policyFilePath);
  const raw = await readFile(absolute, { encoding: "utf8", flag: "r" });
  const doc = parseYaml(raw) as ApprovalPolicyYaml;
  const t = doc.thresholds ?? {};

  return {
    confidenceFloor: t.confidence_floor ?? DEFAULT_APPROVAL_POLICY.confidenceFloor,
    stockStalenessHours:
      t.stock_staleness_hours ?? DEFAULT_APPROVAL_POLICY.stockStalenessHours,
    reportingStalenessHours:
      t.reporting_staleness_hours ?? DEFAULT_APPROVAL_POLICY.reportingStalenessHours,
    effectiveDiscountRegionalAbove:
      t.effective_discount_regional_above ??
      DEFAULT_APPROVAL_POLICY.effectiveDiscountRegionalAbove,
    effectiveDiscountVpAbove:
      t.effective_discount_vp_above ?? DEFAULT_APPROVAL_POLICY.effectiveDiscountVpAbove,
    netTotalRegionalThreshold:
      t.net_total_regional_threshold ?? DEFAULT_APPROVAL_POLICY.netTotalRegionalThreshold,
    duplicateWindowHours:
      t.duplicate_window_hours ?? DEFAULT_APPROVAL_POLICY.duplicateWindowHours
  };
}