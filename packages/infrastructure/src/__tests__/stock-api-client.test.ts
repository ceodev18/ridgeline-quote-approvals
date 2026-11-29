import type { StockItem } from "@ridgeline/domain";

import { StockApiClient } from "../stock/stock-api-client.js";

const sampleItem: StockItem = {
  part_number: "RL171482",
  warehouses: { DAL: 101, PHX: 91, ATL: 66 },
  as_of: "2026-10-12T08:00:00-05:00"
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("StockApiClient", () => {
  const baseConfig = {
    baseUrl: "http://stock.test",
    timeoutMs: 5_000,
    maxRetries: 3,
    batchMax: 50
  };

  it("fetches batch successfully", async () => {
    const fetchFn = jest.fn(async () =>
      jsonResponse(200, {
        items: [sampleItem],
        not_found: ["RL120374"]
      })
    );

    const client = new StockApiClient(baseConfig, fetchFn);
    const states = await client.resolvePartNumbers(["RL171482", "RL120374"]);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const calls = (fetchFn as jest.Mock).mock.calls as unknown[][];
    const firstUrl = String(calls[0]?.[0] ?? "");
    expect(firstUrl).toContain("part_numbers=RL171482%2CRL120374");
    expect(states.get("RL171482")).toEqual({ kind: "found", item: sampleItem });
    expect(states.get("RL120374")).toEqual({ kind: "not_found" });
  });

  it("retries on 503 then succeeds", async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(503, { error: "service_unavailable", retry_after_seconds: 1 })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { items: [sampleItem], not_found: [] })
      );

    const sleep = jest.fn(async () => undefined);
    const client = new StockApiClient(baseConfig, fetchFn, sleep);

    const states = await client.resolvePartNumbers(["RL171482"]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(states.get("RL171482")?.kind).toBe("found");
  });

  it("marks parts unavailable when retries are exhausted", async () => {
    const fetchFn = jest.fn(async () =>
      jsonResponse(503, { error: "service_unavailable", retry_after_seconds: 0 })
    );
    const sleep = jest.fn(async () => undefined);
    const client = new StockApiClient(
      { ...baseConfig, maxRetries: 2 },
      fetchFn,
      sleep
    );

    const states = await client.resolvePartNumbers(["RL171482"]);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(states.get("RL171482")).toEqual({ kind: "unavailable" });
  });

  it("splits batches larger than 50 parts", async () => {
    const fetchFn = jest.fn(async (url: string | URL) => {
      const query = String(url);
      const count = decodeURIComponent(query.split("part_numbers=")[1] ?? "")
        .split(",")
        .filter(Boolean).length;
      return jsonResponse(200, { items: [], not_found: [] });
    });

    const client = new StockApiClient(baseConfig, fetchFn);
    const parts = Array.from({ length: 51 }, (_, i) => `PART-${i}`);
    await client.resolvePartNumbers(parts);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    const batchCalls = (fetchFn as jest.Mock).mock.calls as unknown[][];
    const counts = batchCalls.map((call) => {
      const query = String(call[0]);
      return decodeURIComponent(query.split("part_numbers=")[1] ?? "").split(",").length;
    });
    expect(counts.sort((a, b) => b - a)).toEqual([50, 1]);
  });

  it("maps single-part 404 to not_found", async () => {
    const fetchFn = jest.fn(async () =>
      jsonResponse(404, { error: "not_found", part_number: "RL120374" })
    );
    const client = new StockApiClient(baseConfig, fetchFn);
    const states = await client.resolvePartNumbers(["RL120374"]);
    expect(states.get("RL120374")).toEqual({ kind: "not_found" });
  });
});