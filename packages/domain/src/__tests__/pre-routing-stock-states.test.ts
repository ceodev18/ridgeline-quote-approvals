import { DEFAULT_APPROVAL_POLICY } from "../approval/policy.js";
import { evaluatePreRoutingFlags } from "../approval/evaluate-pre-routing-flags.js";
import type { DraftQuote } from "../quote/draft-quote.js";
import type { StockLookupState } from "../stock/stock-lookup-state.js";

const draft: DraftQuote = {
  draft_id: "DQ-test",
  rfq_id: "RFQ-test",
  customer_id: "C1001",
  created_at: "2026-10-12T09:00:00-05:00",
  prepared_by: "S01",
  proposed_discount_pct: 0,
  lines: [
    {
      line: 1,
      part_number: "A",
      description: "a",
      quantity: 1,
      unit: "EA",
      extraction_confidence: 0.99
    },
    {
      line: 2,
      part_number: "B",
      description: "b",
      quantity: 1,
      unit: "EA",
      extraction_confidence: 0.99
    },
    {
      line: 3,
      part_number: "C",
      description: "c",
      quantity: 1,
      unit: "EA",
      extraction_confidence: 0.99
    }
  ]
};

const stockByPart = new Map<string, StockLookupState>([
  ["A", { kind: "not_found" }],
  [
    "B",
    {
      kind: "found",
      item: {
        part_number: "B",
        warehouses: { DAL: 0, PHX: 0, ATL: 0 },
        as_of: "2026-10-12T08:00:00-05:00"
      }
    }
  ],
  [
    "C",
    {
      kind: "found",
      item: {
        part_number: "C",
        warehouses: { DAL: 1 },
        as_of: "2026-10-09T08:00:00-05:00"
      }
    }
  ],
  ["D", { kind: "unavailable" }]
]);

describe("evaluatePreRoutingFlags stock lookup states", () => {
  it("maps 404, OOS, stale and unavailable to specialist flags", () => {
    const flags = evaluatePreRoutingFlags({
      draft,
      policyNowIso: "2026-10-12T09:30:00-05:00",
      reportingExportedAt: "2026-10-11T02:00:00-05:00",
      stockByPart,
      policy: DEFAULT_APPROVAL_POLICY,
      expiredContractLineNumbers: []
    });

    expect(flags.some((f) => f.kind === "stock_not_found" && f.part_number === "A")).toBe(
      true
    );
    expect(flags.some((f) => f.kind === "out_of_stock" && f.part_number === "B")).toBe(true);
    expect(flags.some((f) => f.kind === "stale_stock" && f.part_number === "C")).toBe(true);
  });

  it("flags stock_api_unavailable", () => {
    const draftWithD = {
      ...draft,
      lines: [
        ...draft.lines,
        {
          line: 4,
          part_number: "D",
          description: "d",
          quantity: 1,
          unit: "EA",
          extraction_confidence: 0.99
        }
      ]
    };
    const flags = evaluatePreRoutingFlags({
      draft: draftWithD,
      policyNowIso: "2026-10-12T09:30:00-05:00",
      reportingExportedAt: "2026-10-11T02:00:00-05:00",
      stockByPart,
      policy: DEFAULT_APPROVAL_POLICY,
      expiredContractLineNumbers: []
    });
    expect(
      flags.some((f) => f.kind === "stock_api_unavailable" && f.part_number === "D")
    ).toBe(true);
  });
});