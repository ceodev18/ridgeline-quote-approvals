import { assignApprovers } from "../approval/assign-approvers.js";
import type { Approver } from "../pricing/reporting.js";

const APPROVERS: Approver[] = [
  {
    approver_id: "U02",
    name: "Tom Becker",
    role: "regional_manager",
    region: "Central",
    backup_approver_id: "U04",
    out_of_office_from: "2026-10-12",
    out_of_office_to: "2026-10-16"
  },
  {
    approver_id: "U04",
    name: "Grant Holloway",
    role: "sales_operations_director",
    region: "ALL",
    backup_approver_id: "U05",
    out_of_office_from: null,
    out_of_office_to: null
  },
  {
    approver_id: "U01",
    name: "Priya Nair",
    role: "regional_manager",
    region: "West",
    backup_approver_id: "U04",
    out_of_office_from: null,
    out_of_office_to: null
  },
  {
    approver_id: "U05",
    name: "Dana Whitfield",
    role: "vp_sales",
    region: "ALL",
    backup_approver_id: null,
    out_of_office_from: null,
    out_of_office_to: null
  },
  {
    approver_id: "S03",
    name: "Jordan Price",
    role: "quote_specialist",
    region: "ALL",
    backup_approver_id: "S01",
    out_of_office_from: null,
    out_of_office_to: null
  }
];

describe("assignApprovers", () => {
  it("routes Central regional OOO to backup U04", () => {
    const result = assignApprovers({
      draft: {
        draft_id: "DQ-24106",
        rfq_id: "RFQ-1014",
        customer_id: "C1001",
        created_at: "2026-10-12T08:50:00-05:00",
        prepared_by: "S03",
        proposed_discount_pct: 5,
        lines: []
      },
      customerRegion: "Central",
      additionalTier: "regional_manager",
      approvers: APPROVERS,
      policyDate: "2026-10-12"
    });

    expect(result.slots).toHaveLength(2);
    expect(result.slots[0]?.approver_id).toBe("S03");
    expect(result.slots[1]?.approver_id).toBe("U04");
    expect(result.slots[1]?.routed_via_backup).toBe(true);
    expect(result.slots[1]?.tier).toBe("regional_manager");
  });

  it("assigns West regional directly when not OOO", () => {
    const result = assignApprovers({
      draft: {
        draft_id: "DQ-24102",
        rfq_id: "RFQ-1010",
        customer_id: "C1008",
        created_at: "2026-10-12T08:11:00-05:00",
        prepared_by: "S03",
        proposed_discount_pct: 18,
        lines: []
      },
      customerRegion: "West",
      additionalTier: "regional_manager",
      approvers: APPROVERS,
      policyDate: "2026-10-12"
    });

    expect(result.slots[1]?.approver_id).toBe("U01");
    expect(result.slots[1]?.routed_via_backup).toBe(false);
  });

  it("assigns VP for vp_sales tier", () => {
    const result = assignApprovers({
      draft: {
        draft_id: "DQ-24104",
        rfq_id: "RFQ-1012",
        customer_id: "C1005",
        created_at: "2026-10-12T08:34:00-05:00",
        prepared_by: "S03",
        proposed_discount_pct: 30,
        lines: []
      },
      customerRegion: "East",
      additionalTier: "vp_sales",
      approvers: APPROVERS,
      policyDate: "2026-10-12"
    });

    expect(result.slots).toHaveLength(2);
    expect(result.slots[1]?.approver_id).toBe("U05");
    expect(result.slots[1]?.tier).toBe("vp_sales");
  });

  it("specialist_only tier has a single specialist slot", () => {
    const result = assignApprovers({
      draft: {
        draft_id: "DQ-24101",
        rfq_id: "RFQ-1009",
        customer_id: "C1002",
        created_at: "2026-10-12T08:05:00-05:00",
        prepared_by: "S03",
        proposed_discount_pct: 8,
        lines: []
      },
      customerRegion: "West",
      additionalTier: "specialist_only",
      approvers: APPROVERS,
      policyDate: "2026-10-12"
    });

    expect(result.slots).toHaveLength(1);
    expect(result.slots[0]?.tier).toBe("specialist_only");
  });
});