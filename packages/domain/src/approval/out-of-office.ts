import type { Approver } from "../pricing/reporting.js";

export function isApproverOutOfOffice(
  approver: Approver,
  policyDate: string
): boolean {
  if (approver.out_of_office_from === null || approver.out_of_office_to === null) {
    return false;
  }
  return (
    approver.out_of_office_from <= policyDate &&
    policyDate <= approver.out_of_office_to
  );
}