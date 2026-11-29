import type { StockBatchResponse, StockItem, StockReadModel } from "@ridgeline/domain";

import type { DataPackPaths } from "../datapack/paths.js";
import { readTextFileUtf8 } from "../io/read-text.js";

export type StockFixture = Record<string, StockItem>;

export async function loadStockFixtureFromPaths(
  paths: DataPackPaths
): Promise<StockFixture> {
  const text = await readTextFileUtf8(paths.stockFixtureFile);
  return JSON.parse(text) as StockFixture;
}

const STOCK_BATCH_MAX = 50;

export class FileStockReadModel implements StockReadModel {
  private cache: StockFixture | null = null;

  constructor(private readonly paths: DataPackPaths) {}

  private async fixture(): Promise<StockFixture> {
    if (this.cache === null) {
      this.cache = await loadStockFixtureFromPaths(this.paths);
    }
    return this.cache;
  }

  async getByPartNumber(partNumber: string): Promise<StockItem | null> {
    const data = await this.fixture();
    return data[partNumber] ?? null;
  }

  async getByPartNumbers(partNumbers: readonly string[]): Promise<StockBatchResponse> {
    if (partNumbers.length > STOCK_BATCH_MAX) {
      throw new Error(`stock batch limit is ${STOCK_BATCH_MAX} part numbers`);
    }
    const data = await this.fixture();
    const items: StockItem[] = [];
    const not_found: string[] = [];
    for (const partNumber of partNumbers) {
      const item = data[partNumber];
      if (item === undefined) {
        not_found.push(partNumber);
      } else {
        items.push(item);
      }
    }
    return { items, not_found };
  }
}