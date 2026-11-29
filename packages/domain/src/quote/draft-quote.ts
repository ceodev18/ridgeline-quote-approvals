/** Inbound draft from the extraction team (data-pack `draft_quotes.json`). */
export type DraftQuoteLine = {
  readonly line: number;
  readonly part_number: string;
  readonly description: string;
  readonly quantity: number;
  readonly unit: string;
  readonly extraction_confidence: number;
};

export type DraftQuote = {
  readonly draft_id: string;
  readonly rfq_id: string;
  readonly customer_id: string;
  readonly created_at: string;
  readonly prepared_by: string;
  readonly proposed_discount_pct: number;
  readonly lines: readonly DraftQuoteLine[];
  readonly note?: string;
};

export type DraftQuoteFile = {
  readonly drafts: readonly DraftQuote[];
};

/** Stable fingerprint for duplicate detection (rule 11). */
export type QuoteLineFingerprint = readonly {
  readonly part_number: string;
  readonly quantity: number;
  readonly unit: string;
}[];

export function buildQuoteLineFingerprint(
  lines: readonly DraftQuoteLine[]
): QuoteLineFingerprint {
  return [...lines]
    .map((l) => ({
      part_number: l.part_number,
      quantity: l.quantity,
      unit: l.unit
    }))
    .sort((a, b) => {
      const byPart = a.part_number.localeCompare(b.part_number);
      if (byPart !== 0) return byPart;
      const byQty = a.quantity - b.quantity;
      if (byQty !== 0) return byQty;
      return a.unit.localeCompare(b.unit);
    });
}