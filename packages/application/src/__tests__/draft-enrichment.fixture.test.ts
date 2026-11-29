import * as path from "node:path";

import { DEFAULT_APPROVAL_POLICY, type PreRoutingFlagKind } from "@ridgeline/domain";
import { createDataPackReaders } from "@ridgeline/infrastructure";

import { enrichDraftQuoteFromStockLookup } from "../enrichment/enrich-draft-quote.js";

const DATA_PACK_ROOT = path.resolve(process.cwd(), "data-pack_platform");
const POLICY_NOW = "2026-10-12T09:30:00-05:00";

type DraftExpectation = {
  readonly effective_discount: number;
  readonly net_total: number;
  readonly list_total: number;
  readonly flagKinds: readonly PreRoutingFlagKind[];
  readonly linesWithFlags?: Readonly<Partial<Record<PreRoutingFlagKind, readonly number[]>>>;
};

const EXPECTATIONS: Record<string, DraftExpectation> = {
  "DQ-24101": {
    effective_discount: 0.0797,
    net_total: 435.36,
    list_total: 473.08,
    flagKinds: []
  },
  "DQ-24102": {
    effective_discount: 0.18,
    net_total: 132.47,
    list_total: 161.54,
    flagKinds: []
  },
  "DQ-24103": {
    effective_discount: 0.2623,
    net_total: 728.7,
    list_total: 987.82,
    flagKinds: ["stock_not_found"],
    linesWithFlags: { stock_not_found: [3] }
  },
  "DQ-24104": {
    effective_discount: 0.3,
    net_total: 2191,
    list_total: 3130,
    flagKinds: ["stale_stock"],
    linesWithFlags: { stale_stock: [1] }
  },
  "DQ-24105": {
    effective_discount: 0.0492,
    net_total: 471.6,
    list_total: 496,
    flagKinds: ["low_confidence"],
    linesWithFlags: { low_confidence: [3] }
  },
  "DQ-24106": {
    effective_discount: 0.05,
    net_total: 47652.8,
    list_total: 50160,
    flagKinds: []
  },
  "DQ-24107": {
    effective_discount: 0.1538,
    net_total: 456.55,
    list_total: 539.5,
    flagKinds: ["expired_contract"],
    linesWithFlags: { expired_contract: [1] }
  },
  "DQ-24108": {
    effective_discount: 0.1,
    net_total: 1517.4,
    list_total: 1686,
    flagKinds: ["out_of_stock"],
    linesWithFlags: { out_of_stock: [1] }
  },
  "DQ-24109": {
    effective_discount: 0.1835,
    net_total: 1410.12,
    list_total: 1727,
    flagKinds: ["low_confidence", "stale_stock"],
    linesWithFlags: { low_confidence: [3], stale_stock: [6] }
  },
  "DQ-24110": {
    effective_discount: 0.18,
    net_total: 132.47,
    list_total: 161.54,
    flagKinds: []
  }
};

function linesForKind(
  flags: readonly { kind: PreRoutingFlagKind; line?: number }[],
  kind: PreRoutingFlagKind
): number[] {
  return flags
    .filter((f) => f.kind === kind && f.line !== undefined)
    .map((f) => f.line as number)
    .sort((a, b) => a - b);
}

describe("draft pricing and pre-routing flags (10 real drafts)", () => {
  const readers = createDataPackReaders(DATA_PACK_ROOT);

  it.each(Object.keys(EXPECTATIONS))(
    "enriches %s",
    async (draftId) => {
      const [snapshot, drafts] = await Promise.all([
        readers.reporting.load(),
        readers.drafts.loadAll()
      ]);
      const draft = drafts.find((d) => d.draft_id === draftId);
      expect(draft).toBeDefined();

      const enrichment = await enrichDraftQuoteFromStockLookup({
        draft: draft!,
        catalog: {
          products: snapshot.products,
          contractPrices: snapshot.contractPrices
        },
        reportingExportedAt: snapshot.metadata.exported_at,
        policyNowIso: POLICY_NOW,
        policy: DEFAULT_APPROVAL_POLICY,
        stockLookup: (part) => readers.stock.getByPartNumber(part)
      });

      const expected = EXPECTATIONS[draftId]!;
      expect(enrichment.draft_id).toBe(draftId);
      expect(enrichment.pricing.net_total).toBeCloseTo(expected.net_total, 2);
      expect(enrichment.pricing.list_total).toBeCloseTo(expected.list_total, 2);
      expect(enrichment.pricing.effective_discount).toBeCloseTo(
        expected.effective_discount,
        4
      );

      const kinds = [
        ...new Set(enrichment.pre_routing_flags.map((f) => f.kind))
      ].sort();
      expect(kinds).toEqual([...expected.flagKinds].sort());

      for (const [kind, lines] of Object.entries(expected.linesWithFlags ?? {})) {
        expect(linesForKind(enrichment.pre_routing_flags, kind as PreRoutingFlagKind)).toEqual(
          [...lines!].sort((a, b) => a - b)
        );
      }

      const expiredLines = enrichment.pricing.lines
        .filter((l) => l.contract_expired)
        .map((l) => l.line);
      const expectedExpired =
        expected.linesWithFlags?.expired_contract ?? [];
      expect(expiredLines).toEqual(expectedExpired);
    }
  );

  it("does not flag reporting export as stale on reference date", async () => {
    const snapshot = await readers.reporting.load();
    const draft = (await readers.drafts.loadAll()).find((d) => d.draft_id === "DQ-24101")!;
    const enrichment = await enrichDraftQuoteFromStockLookup({
      draft,
      catalog: {
        products: snapshot.products,
        contractPrices: snapshot.contractPrices
      },
      reportingExportedAt: snapshot.metadata.exported_at,
      policyNowIso: POLICY_NOW,
      stockLookup: (part) => readers.stock.getByPartNumber(part)
    });
    expect(
      enrichment.pre_routing_flags.some((f) => f.kind === "stale_reporting_export")
    ).toBe(false);
  });
});