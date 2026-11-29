import { DEFAULT_APPROVAL_POLICY } from "../index.js";

describe("@ridgeline/domain", () => {
  it("exposes default approval policy thresholds", () => {
    expect(DEFAULT_APPROVAL_POLICY.confidenceFloor).toBe(0.85);
    expect(DEFAULT_APPROVAL_POLICY.netTotalRegionalThreshold).toBe(25_000);
  });
});