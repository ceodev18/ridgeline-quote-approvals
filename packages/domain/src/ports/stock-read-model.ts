import type { StockBatchResponse, StockItem } from "../stock/stock-snapshot.js";

export interface StockReadModel {
  getByPartNumber(partNumber: string): Promise<StockItem | null>;
  getByPartNumbers(partNumbers: readonly string[]): Promise<StockBatchResponse>;
}