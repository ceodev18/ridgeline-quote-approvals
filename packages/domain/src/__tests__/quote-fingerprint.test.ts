import { buildQuoteLineFingerprint, type DraftQuoteLine } from "../quote/draft-quote.js";

describe("buildQuoteLineFingerprint", () => {
  const dq24102Lines: DraftQuoteLine[] = [
    {
      line: 1,
      part_number: "RL142504",
      description: "x",
      quantity: 3,
      unit: "BX",
      extraction_confidence: 0.97
    },
    {
      line: 2,
      part_number: "RL153354",
      description: "y",
      quantity: 5,
      unit: "BX",
      extraction_confidence: 0.97
    },
    {
      line: 3,
      part_number: "RL165909",
      description: "z",
      quantity: 4,
      unit: "PK",
      extraction_confidence: 0.97
    }
  ];

  it("is order-independent", () => {
    const reversed = [...dq24102Lines].reverse();
    expect(buildQuoteLineFingerprint(dq24102Lines)).toEqual(
      buildQuoteLineFingerprint(reversed)
    );
  });
});