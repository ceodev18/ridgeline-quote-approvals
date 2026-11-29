import type { StockBatchResponse, StockItem, StockReadModel } from "@ridgeline/domain";
import type { StockLookupState } from "@ridgeline/domain";

import { chunkArray } from "./chunk-array.js";
import { STOCK_API_BATCH_MAX } from "./stock-api-constants.js";

export type StockApiClientConfig = {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly batchMax?: number;
};

type ServiceUnavailableBody = {
  readonly error?: string;
  readonly retry_after_seconds?: number;
};

export type FetchLike = (
  input: string | URL,
  init?: RequestInit
) => Promise<Response>;

export type SleepFn = (ms: number) => Promise<void>;

const defaultSleep: SleepFn = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

function jitterMs(maxJitter: number): number {
  return Math.floor(Math.random() * maxJitter);
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

export class StockApiClient implements StockReadModel {
  private readonly batchMax: number;

  constructor(
    private readonly config: StockApiClientConfig,
    private readonly fetchFn: FetchLike = globalThis.fetch,
    private readonly sleep: SleepFn = defaultSleep
  ) {
    this.batchMax = config.batchMax ?? STOCK_API_BATCH_MAX;
  }

  async getByPartNumber(partNumber: string): Promise<StockItem | null> {
    const states = await this.resolvePartNumbers([partNumber]);
    const state = states.get(partNumber);
    if (state?.kind === "found") {
      return state.item;
    }
    return null;
  }

  async getByPartNumbers(partNumbers: readonly string[]): Promise<StockBatchResponse> {
    const states = await this.resolvePartNumbers(partNumbers);
    const items: StockItem[] = [];
    const not_found: string[] = [];
    for (const partNumber of partNumbers) {
      const state = states.get(partNumber);
      if (state?.kind === "found") {
        items.push(state.item);
      } else if (state?.kind === "not_found" || state === undefined) {
        not_found.push(partNumber);
      }
    }
    return { items, not_found };
  }

  async resolvePartNumbers(
    partNumbers: readonly string[]
  ): Promise<Map<string, StockLookupState>> {
    const unique = [...new Set(partNumbers)];
    const result = new Map<string, StockLookupState>();
    if (unique.length === 0) {
      return result;
    }

    const chunks = chunkArray(unique, this.batchMax);
    await Promise.all(
      chunks.map(async (chunk) => {
        const chunkResult = await this.fetchBatch(chunk);
        for (const [part, state] of chunkResult) {
          result.set(part, state);
        }
      })
    );
    return result;
  }

  private async fetchBatch(
    partNumbers: string[]
  ): Promise<Map<string, StockLookupState>> {
    const out = new Map<string, StockLookupState>();
    if (partNumbers.length === 1) {
      const part = partNumbers[0]!;
      const state = await this.fetchSingleWithRetry(part);
      out.set(part, state);
      return out;
    }

    const query = encodeURIComponent(partNumbers.join(","));
    const url = `${normalizeBaseUrl(this.config.baseUrl)}/v1/stock?part_numbers=${query}`;
    const response = await this.fetchWithRetry(url);

    if (response.status === 503 || response.status >= 500) {
      for (const part of partNumbers) {
        out.set(part, { kind: "unavailable" });
      }
      return out;
    }

    if (!response.ok) {
      for (const part of partNumbers) {
        out.set(part, { kind: "unavailable" });
      }
      return out;
    }

    const body = (await response.json()) as StockBatchResponse;
    const foundParts = new Set<string>();
    for (const item of body.items) {
      foundParts.add(item.part_number);
      out.set(item.part_number, { kind: "found", item });
    }
    for (const part of body.not_found) {
      out.set(part, { kind: "not_found" });
      foundParts.add(part);
    }
    for (const part of partNumbers) {
      if (!foundParts.has(part) && !out.has(part)) {
        out.set(part, { kind: "not_found" });
      }
    }
    return out;
  }

  private async fetchSingleWithRetry(partNumber: string): Promise<StockLookupState> {
    const url = `${normalizeBaseUrl(this.config.baseUrl)}/v1/stock/${encodeURIComponent(partNumber)}`;
    const response = await this.fetchWithRetry(url);

    if (response.status === 503) {
      return { kind: "unavailable" };
    }
    if (response.status === 404) {
      return { kind: "not_found" };
    }
    if (!response.ok) {
      return { kind: "unavailable" };
    }

    const item = (await response.json()) as StockItem;
    return { kind: "found", item };
  }

  private async fetchWithRetry(url: string): Promise<Response> {
    let attempt = 0;
    while (true) {
      const response = await this.fetchTimed(url);
      if (response.status !== 503) {
        return response;
      }
      if (attempt >= this.config.maxRetries) {
        return response;
      }

      let retryAfterSeconds = 2;
      try {
        const body = (await response.clone().json()) as ServiceUnavailableBody;
        if (typeof body.retry_after_seconds === "number") {
          retryAfterSeconds = body.retry_after_seconds;
        }
      } catch {
        // ignore JSON parse errors on 503
      }

      const backoffMs = Math.min(1000 * 2 ** attempt, 8000);
      const delayMs = retryAfterSeconds * 1000 + backoffMs + jitterMs(250);
      await this.sleep(delayMs);
      attempt += 1;
    }
  }

  private async fetchTimed(url: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      return await this.fetchFn(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return new Response(JSON.stringify({ error: "timeout" }), { status: 504 });
      }
      return new Response(JSON.stringify({ error: "network" }), { status: 503 });
    } finally {
      clearTimeout(timer);
    }
  }
}