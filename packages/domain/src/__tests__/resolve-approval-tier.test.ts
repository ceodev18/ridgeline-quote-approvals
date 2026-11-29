import { DEFAULT_APPROVAL_POLICY } from "../approval/policy.js";
import { resolveAdditionalApprovalTier } from "../approval/resolve-approval-tier.js";

describe("resolveAdditionalApprovalTier", () => {
  const policy = DEFAULT_APPROVAL_POLICY;

  it("specialist_only at 15% and under $25k", () => {
    expect(
      resolveAdditionalApprovalTier(
        { effective_discount: 0.15, net_total: 24_999.99 },
        policy
      )
    ).toBe("specialist_only");
  });

  it("regional when effective discount exceeds 15%", () => {
    expect(
      resolveAdditionalApprovalTier({ effective_discount: 0.1501, net_total: 100 }, policy)
    ).toBe("regional_manager");
  });

  it("regional when net is $25k or more with low discount", () => {
    expect(
      resolveAdditionalApprovalTier({ effective_discount: 0.05, net_total: 25_000 }, policy)
    ).toBe("regional_manager");
  });

  it("regional at 25% effective (VP requires above 25%)", () => {
    expect(
      resolveAdditionalApprovalTier({ effective_discount: 0.25, net_total: 1_000 }, policy)
    ).toBe("regional_manager");
  });

  it("vp when effective discount exceeds 25%", () => {
    expect(
      resolveAdditionalApprovalTier({ effective_discount: 0.2501, net_total: 100 }, policy)
    ).toBe("vp_sales");
  });
});