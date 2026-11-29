import * as path from "node:path";

import {
  buildQuoteLineFingerprint,
  isOutOfStockEverywhere,
  totalStockQuantity
} from "@ridgeline/domain";

import { createDataPackReaders } from "../datapack/create-readers.js";

const DATA_PACK_ROOT = path.resolve(process.cwd(), "data-pack_platform");

describe("data-pack loaders (read-only fixtures)", () => {
  const readers = createDataPackReaders(DATA_PACK_ROOT);

  it("loads 10 draft quotes including duplicate pair RFQ-1010", async () => {
    const drafts = await readers.drafts.loadAll();
    expect(drafts).toHaveLength(10);
    const rfq1010 = drafts.filter((d) => d.rfq_id === "RFQ-1010");
    expect(rfq1010).toHaveLength(2);
    expect(buildQuoteLineFingerprint(rfq1010[0]!.lines)).toEqual(
      buildQuoteLineFingerprint(rfq1010[1]!.lines)
    );
    expect(drafts.find((d) => d.draft_id === "DQ-24110")?.note).toContain("resubmitted");
  });

  it("loads reporting snapshot with expected export metadata", async () => {
    const snapshot = await readers.reporting.load();
    expect(snapshot.customers).toHaveLength(10);
    expect(snapshot.approvers.length).toBeGreaterThanOrEqual(8);
    expect(snapshot.products.length).toBeGreaterThan(100);
    expect(snapshot.contractPrices.length).toBeGreaterThan(50);
    expect(snapshot.metadata.exported_at).toBe("2026-10-11T02:00:00-05:00");
    const tom = snapshot.approvers.find((a) => a.approver_id === "U02");
    expect(tom?.out_of_office_from).toBe("2026-10-12");
  });

  it("loads stock fixture with RL110322 out of stock and RL120374 missing", async () => {
    const stockApi = readers.stock;
    const zero = await stockApi.getByPartNumber("RL110322");
    expect(zero).not.toBeNull();
    expect(isOutOfStockEverywhere(zero!)).toBe(true);

    const missing = await stockApi.getByPartNumber("RL120374");
    expect(missing).toBeNull();

    const batch = await stockApi.getByPartNumbers(["RL171482", "RL120374"]);
    expect(batch.items).toHaveLength(1);
    expect(batch.not_found).toEqual(["RL120374"]);
    expect(totalStockQuantity(batch.items[0]!)).toBeGreaterThan(0);
  });

  it("resolves paths under data-pack root only", () => {
    expect(readers.paths.draftQuotesFile).toContain("draft_quotes.json");
    expect(readers.paths.root).toBe(DATA_PACK_ROOT);
  });
});