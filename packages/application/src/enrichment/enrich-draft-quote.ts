import {
  calculateQuotePricing,
  DEFAULT_APPROVAL_POLICY,
  evaluatePreRoutingFlags,
  expiredContractLineNumbersFromPricing,
  legacyStockMapToLookupStates,
  stockLookupStateFromNullableItem,
  type ApprovalPolicyConfig,
  type DraftQuote,
  type PreRoutingFlag,
  type PricingCatalog,
  type QuotePricingTotals,
  type StockItem,
  type StockLookupState
} from "@ridgeline/domain";

export type DraftEnrichment = {
  readonly draft_id: string;
  readonly pricing: QuotePricingTotals;
  readonly pre_routing_flags: readonly PreRoutingFlag[];
};

export type EnrichDraftQuoteInput = {
  readonly draft: DraftQuote;
  readonly catalog: PricingCatalog;
  readonly stockByPart: ReadonlyMap<string, StockLookupState>;
  readonly reportingExportedAt: string;
  readonly policyNowIso: string;
  readonly policy?: ApprovalPolicyConfig;
};

export function enrichDraftQuote(input: EnrichDraftQuoteInput): DraftEnrichment {
  const policy = input.policy ?? DEFAULT_APPROVAL_POLICY;
  const pricing = calculateQuotePricing(
    input.draft,
    input.catalog,
    input.policyNowIso
  );

  const preRoutingFlags = evaluatePreRoutingFlags({
    draft: input.draft,
    policyNowIso: input.policyNowIso,
    reportingExportedAt: input.reportingExportedAt,
    stockByPart: input.stockByPart,
    policy,
    expiredContractLineNumbers: expiredContractLineNumbersFromPricing(pricing.lines)
  });

  return {
    draft_id: input.draft.draft_id,
    pricing,
    pre_routing_flags: preRoutingFlags
  };
}

async function buildStockStateMapForDraft(
  draft: DraftQuote,
  lookup: (part: string) => Promise<StockItem | null>
): Promise<Map<string, StockLookupState>> {
  const partNumbers = [...new Set(draft.lines.map((l) => l.part_number))];
  const map = new Map<string, StockLookupState>();
  await Promise.all(
    partNumbers.map(async (part) => {
      const item = await lookup(part);
      map.set(part, stockLookupStateFromNullableItem(item));
    })
  );
  return map;
}

export async function enrichDraftQuoteFromStockLookup(
  input: Omit<EnrichDraftQuoteInput, "stockByPart"> & {
    readonly stockLookup: (partNumber: string) => Promise<StockItem | null>;
  }
): Promise<DraftEnrichment> {
  const stockByPart = await buildStockStateMapForDraft(input.draft, input.stockLookup);
  return enrichDraftQuote({ ...input, stockByPart });
}

export async function enrichDraftQuoteFromStockStates(
  input: Omit<EnrichDraftQuoteInput, "stockByPart"> & {
    readonly resolveStock: (
      partNumbers: readonly string[]
    ) => Promise<ReadonlyMap<string, StockLookupState>>;
  }
): Promise<DraftEnrichment> {
  const partNumbers = [...new Set(input.draft.lines.map((l) => l.part_number))];
  const stockByPart = new Map(await input.resolveStock(partNumbers));
  return enrichDraftQuote({ ...input, stockByPart });
}

/** Bridge for file-fixture lookups that return nullable items. */
export function enrichFromLegacyNullableStockMap(
  input: Omit<EnrichDraftQuoteInput, "stockByPart"> & {
    readonly stockByPart: ReadonlyMap<string, StockItem | null>;
  }
): DraftEnrichment {
  return enrichDraftQuote({
    ...input,
    stockByPart: legacyStockMapToLookupStates(input.stockByPart)
  });
}