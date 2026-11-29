import type { DraftQuote } from "../quote/draft-quote.js";

export interface DraftQuoteReader {
  loadAll(): Promise<readonly DraftQuote[]>;
}