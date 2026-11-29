import { PACKAGE_NAME } from "../index.js";

describe("@ridgeline/shared", () => {
  it("exposes package identity", () => {
    expect(PACKAGE_NAME).toBe("@ridgeline/shared");
  });
});