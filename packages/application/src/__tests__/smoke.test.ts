import { enrichDraftQuote } from "../index.js";

describe("@ridgeline/application", () => {
  it("exports enrichDraftQuote", () => {
    expect(typeof enrichDraftQuote).toBe("function");
  });
});