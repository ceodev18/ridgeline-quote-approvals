import * as path from "node:path";

import { loadApprovalPolicyFromFile } from "../config/load-approval-policy.js";

describe("loadApprovalPolicyFromFile", () => {
  it("parses config/approval-policy.yaml", async () => {
    const file = path.resolve(process.cwd(), "config/approval-policy.yaml");
    const policy = await loadApprovalPolicyFromFile(file);
    expect(policy.confidenceFloor).toBe(0.85);
    expect(policy.effectiveDiscountRegionalAbove).toBe(0.15);
  });
});