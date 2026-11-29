import type { DraftQuote, DraftQuoteFile, DraftQuoteReader } from "@ridgeline/domain";

import type { DataPackPaths } from "../datapack/paths.js";
import { readTextFileUtf8 } from "../io/read-text.js";

function parseDraftQuote(raw: DraftQuoteFile["drafts"][number]): DraftQuote {
  return {
    draft_id: raw.draft_id,
    rfq_id: raw.rfq_id,
    customer_id: raw.customer_id,
    created_at: raw.created_at,
    prepared_by: raw.prepared_by,
    proposed_discount_pct: raw.proposed_discount_pct,
    lines: raw.lines.map((line) => ({
      line: line.line,
      part_number: line.part_number,
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      extraction_confidence: line.extraction_confidence
    })),
    ...(raw.note !== undefined ? { note: raw.note } : {})
  };
}

export async function loadDraftQuotesFromPaths(
  paths: DataPackPaths
): Promise<readonly DraftQuote[]> {
  const text = await readTextFileUtf8(paths.draftQuotesFile);
  const parsed = JSON.parse(text) as DraftQuoteFile;
  return parsed.drafts.map(parseDraftQuote);
}

export class FileDraftQuoteReader implements DraftQuoteReader {
  constructor(private readonly paths: DataPackPaths) {}

  loadAll(): Promise<readonly DraftQuote[]> {
    return loadDraftQuotesFromPaths(this.paths);
  }
}