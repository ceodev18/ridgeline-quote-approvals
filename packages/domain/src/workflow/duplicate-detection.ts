import { buildQuoteLineFingerprint } from "../quote/draft-quote.js";
import { quoteLineFingerprintsEqual } from "../quote/fingerprint-equals.js";
import { parseInstantMs } from "../time/policy-date.js";
import type { DraftQuote } from "../quote/draft-quote.js";

export type DuplicateDetectionResult =
  | { readonly is_duplicate: false }
  | { readonly is_duplicate: true; readonly duplicate_of: string };

/**
 * Rule 11: same `rfq_id` and line fingerprint as an earlier draft within `windowHours`.
 * Returns the original (earliest matching) draft_id.
 */
export function findDuplicateOriginalDraft(
  candidate: DraftQuote,
  priorDrafts: readonly DraftQuote[],
  windowHours: number
): DuplicateDetectionResult {
  const candidateFp = buildQuoteLineFingerprint(candidate.lines);
  const candidateMs = parseInstantMs(candidate.created_at);

  let original: DraftQuote | null = null;
  let originalMs = Number.POSITIVE_INFINITY;

  for (const prior of priorDrafts) {
    if (prior.draft_id === candidate.draft_id) {
      continue;
    }
    if (prior.rfq_id !== candidate.rfq_id) {
      continue;
    }

    const priorMs = parseInstantMs(prior.created_at);
    if (priorMs >= candidateMs) {
      continue;
    }

    const hoursApart = (candidateMs - priorMs) / (1000 * 60 * 60);
    if (hoursApart > windowHours) {
      continue;
    }

    const priorFp = buildQuoteLineFingerprint(prior.lines);
    if (!quoteLineFingerprintsEqual(candidateFp, priorFp)) {
      continue;
    }

    if (priorMs < originalMs) {
      original = prior;
      originalMs = priorMs;
    }
  }

  if (original === null) {
    return { is_duplicate: false };
  }
  return { is_duplicate: true, duplicate_of: original.draft_id };
}