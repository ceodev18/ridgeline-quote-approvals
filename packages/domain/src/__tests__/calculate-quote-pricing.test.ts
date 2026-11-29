import { calculateQuotePricing } from "../pricing/calculate-quote-pricing.js";
import type { Product } from "../pricing/reporting.js";
import type { DraftQuote } from "../quote/draft-quote.js";

const POLICY_NOW = "2026-10-12T09:30:00-05:00";

function product(part: string, listPrice: number): Product {
  return {
    part_number: part,
    description: part,
    category: "bearings",
    unit: "EA",
    list_price: listPrice,
    status: "active",
    replaced_by: null,
    primary_warehouse: "DAL"
  };
}

describe("calculateQuotePricing", () => {
  it("DQ-24101 rounds discounted unit prices per line before summing net total", () => {
    const draft: DraftQuote = {
      draft_id: "DQ-24101",
      rfq_id: "RFQ-1009",
      customer_id: "C1002",
      created_at: "2026-10-12T08:05:00-05:00",
      prepared_by: "S01",
      proposed_discount_pct: 8,
      lines: [
        {
          line: 1,
          part_number: "RL104165",
          description: "bearing",
          quantity: 30,
          unit: "EA",
          extraction_confidence: 0.99
        },
        {
          line: 2,
          part_number: "RL134671",
          description: "seal",
          quantity: 8,
          unit: "EA",
          extraction_confidence: 0.97
        },
        {
          line: 3,
          part_number: "RL159429",
          description: "coupling",
          quantity: 2,
          unit: "EA",
          extraction_confidence: 0.96
        }
      ]
    };

    const pricing = calculateQuotePricing(
      draft,
      {
        products: [
          product("RL104165", 9.3),
          product("RL134671", 12.76),
          product("RL159429", 46)
        ],
        contractPrices: []
      },
      POLICY_NOW
    );

    expect(pricing.list_total).toBe(473.08);
    expect(pricing.net_total).toBe(435.36);
    expect(pricing.effective_discount).toBe(0.0797);
  });
});