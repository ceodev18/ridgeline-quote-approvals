import type { QuoteLineFingerprint } from "./draft-quote.js";

export function quoteLineFingerprintsEqual(
  a: QuoteLineFingerprint,
  b: QuoteLineFingerprint
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((line, index) => {
    const other = b[index];
    if (other === undefined) {
      return false;
    }
    return (
      line.part_number === other.part_number &&
      line.quantity === other.quantity &&
      line.unit === other.unit
    );
  });
}