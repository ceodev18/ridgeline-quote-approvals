import { loadEnvFromProcess } from "../index.js";

describe("@ridgeline/infrastructure", () => {
  it("maps known env keys", () => {
    const cfg = loadEnvFromProcess({
      DATA_PACK_ROOT: "./data-pack_platform",
      PORT: "3000"
    });
    expect(cfg.dataPackRoot).toBe("./data-pack_platform");
    expect(cfg.port).toBe(3000);
  });
});