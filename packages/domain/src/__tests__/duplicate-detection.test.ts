import { DEFAULT_APPROVAL_POLICY } from "../approval/policy.js";
import type { DraftQuote } from "../quote/draft-quote.js";
import { findDuplicateOriginalDraft } from "../workflow/duplicate-detection.js";

const baseLines: DraftQuote["lines"] = [
  {
    line: 1,
    part_number: "RL142504",
    description: "x",
    quantity: 3,
    unit: "BX",
    extraction_confidence: 0.97
  }
];

function draft(
  id: string,
  rfq: string,
  createdAt: string,
  lines: DraftQuote["lines"] = baseLines
): DraftQuote {
  return {
    draft_id: id,
    rfq_id: rfq,
    customer_id: "C1008",
    created_at: createdAt,
    prepared_by: "S02",
    proposed_discount_pct: 18,
    lines
  };
}

describe("findDuplicateOriginalDraft", () => {
  const window = DEFAULT_APPROVAL_POLICY.duplicateWindowHours;

  it("detects DQ-24110 as duplicate of DQ-24102 from fixture times", () => {
    const original = draft("DQ-24102", "RFQ-1010", "2026-10-12T08:11:00-05:00");
  const dupe = draft("DQ-24110", "RFQ-1010", "2026-10-12T09:25:00-05:00");

    const result = findDuplicateOriginalDraft(dupe, [original], window);
    expect(result).toEqual({ is_duplicate: true, duplicate_of: "DQ-24102" });
  });

  it("does not flag different lines on same rfq", () => {
    const original = draft("DQ-A", "RFQ-9", "2026-10-12T08:00:00-05:00");
    const differentQty = draft("DQ-B", "RFQ-9", "2026-10-12T09:00:00-05:00", [
      { ...baseLines[0]!, quantity: 99 }
    ]);
    const result = findDuplicateOriginalDraft(differentQty, [original], window);
    expect(result).toEqual({ is_duplicate: false });
  });

  it("does not flag when outside the 24-hour window", () => {
    const original = draft("DQ-A", "RFQ-9", "2026-10-10T08:00:00-05:00");
    const late = draft("DQ-B", "RFQ-9", "2026-10-12T09:00:00-05:00");
    const result = findDuplicateOriginalDraft(late, [original], window);
    expect(result).toEqual({ is_duplicate: false });
  });
});