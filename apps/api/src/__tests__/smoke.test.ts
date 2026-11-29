import { createApiContext } from "../bootstrap.js";

describe("@ridgeline/api", () => {
  it("bootstraps service with data pack", async () => {
    const ctx = await createApiContext({
      dataPackRoot: `${process.cwd()}/data-pack_platform`,
      policyNowIso: "2026-10-12T09:30:00-05:00"
    });
    expect(ctx.service.listPendingApprovals()).toEqual([]);
  });
});