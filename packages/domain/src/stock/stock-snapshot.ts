export type WarehouseCode = "DAL" | "PHX" | "ATL";

export type StockWarehouses = Partial<Record<WarehouseCode, number>> & Record<string, number>;

export type StockItem = {
  readonly part_number: string;
  readonly warehouses: StockWarehouses;
  readonly as_of: string;
};

export type StockLookupResult =
  | { readonly status: "found"; readonly item: StockItem }
  | { readonly status: "not_found"; readonly part_number: string };

export type StockBatchResponse = {
  readonly items: readonly StockItem[];
  readonly not_found: readonly string[];
};

export function totalStockQuantity(item: StockItem): number {
  return Object.values(item.warehouses).reduce((sum, qty) => sum + qty, 0);
}

export function isOutOfStockEverywhere(item: StockItem): boolean {
  return totalStockQuantity(item) === 0;
}