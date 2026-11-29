import type { StockItem } from "./stock-snapshot.js";

export type StockLookupState =
  | { readonly kind: "found"; readonly item: StockItem }
  | { readonly kind: "not_found" }
  | { readonly kind: "unavailable" };

export function stockLookupStateFromNullableItem(
  item: StockItem | null | undefined
): StockLookupState {
  if (item === null || item === undefined) {
    return { kind: "not_found" };
  }
  return { kind: "found", item };
}