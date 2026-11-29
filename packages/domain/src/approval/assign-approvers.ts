import type { Approver, CustomerRegion } from "../pricing/reporting.js";
import type { DraftQuote } from "../quote/draft-quote.js";
import type { ApprovalTier, RequiredApproverSlot } from "./policy.js";
import { isApproverOutOfOffice } from "./out-of-office.js";

export type ApproverDirectory = ReadonlyMap<string, Approver>;

export function indexApprovers(approvers: readonly Approver[]): ApproverDirectory {
  return new Map(approvers.map((a) => [a.approver_id, a]));
}

function resolveAssignee(
  approver: Approver,
  directory: ApproverDirectory,
  policyDate: string
): { approver_id: string; routed_via_backup: boolean } {
  if (isApproverOutOfOffice(approver, policyDate) && approver.backup_approver_id !== null) {
    const backup = directory.get(approver.backup_approver_id);
    if (backup === undefined) {
      throw new Error(`missing backup approver ${approver.backup_approver_id}`);
    }
    return { approver_id: backup.approver_id, routed_via_backup: true };
  }
  return { approver_id: approver.approver_id, routed_via_backup: false };
}

function findRegionalManager(
  approvers: readonly Approver[],
  region: CustomerRegion
): Approver {
  const manager = approvers.find(
    (a) => a.role === "regional_manager" && a.region === region
  );
  if (manager === undefined) {
    throw new Error(`no regional_manager for region ${region}`);
  }
  return manager;
}

function findVpSales(approvers: readonly Approver[]): Approver {
  const vp = approvers.find((a) => a.role === "vp_sales");
  if (vp === undefined) {
    throw new Error("no vp_sales approver configured");
  }
  return vp;
}

export type AssignApproversInput = {
  readonly draft: DraftQuote;
  readonly customerRegion: CustomerRegion;
  readonly additionalTier: ApprovalTier;
  readonly approvers: readonly Approver[];
  readonly policyDate: string;
};

export type ApprovalAssignment = {
  readonly additional_tier: ApprovalTier;
  readonly slots: readonly RequiredApproverSlot[];
};

export function assignApprovers(input: AssignApproversInput): ApprovalAssignment {
  const directory = indexApprovers(input.approvers);
  const specialist = directory.get(input.draft.prepared_by);
  if (specialist === undefined) {
    throw new Error(`unknown specialist prepared_by ${input.draft.prepared_by}`);
  }
  if (specialist.role !== "quote_specialist") {
    throw new Error(`prepared_by ${input.draft.prepared_by} is not a quote_specialist`);
  }

  const specialistResolved = resolveAssignee(specialist, directory, input.policyDate);

  const slots: RequiredApproverSlot[] = [
    {
      tier: "specialist_only",
      approver_id: specialistResolved.approver_id,
      role: specialist.role,
      region: specialist.region,
      routed_via_backup: specialistResolved.routed_via_backup
    }
  ];

  if (input.additionalTier === "regional_manager") {
    const regional = findRegionalManager(input.approvers, input.customerRegion);
    const regionalResolved = resolveAssignee(regional, directory, input.policyDate);
    slots.push({
      tier: "regional_manager",
      approver_id: regionalResolved.approver_id,
      role: regional.role,
      region: regional.region,
      routed_via_backup: regionalResolved.routed_via_backup
    });
  } else if (input.additionalTier === "vp_sales") {
    const vp = findVpSales(input.approvers);
    const vpResolved = resolveAssignee(vp, directory, input.policyDate);
    slots.push({
      tier: "vp_sales",
      approver_id: vpResolved.approver_id,
      role: vp.role,
      region: vp.region,
      routed_via_backup: vpResolved.routed_via_backup
    });
  }

  return {
    additional_tier: input.additionalTier,
    slots
  };
}