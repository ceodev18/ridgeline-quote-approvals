import type { ApprovalPolicyConfig, PreRoutingFlag } from "./policy.js";
import { isOutOfStockEverywhere } from "../stock/stock-snapshot.js";
import type { StockLookupState } from "../stock/stock-lookup-state.js";
import { stockLookupStateFromNullableItem } from "../stock/stock-lookup-state.js";
import type { StockItem } from "../stock/stock-snapshot.js";
import type { DraftQuote } from "../quote/draft-quote.js";
import { hoursBetweenEarlierAndLater } from "../time/policy-date.js";

export type PreRoutingEvaluationInput = {
  readonly draft: DraftQuote;
  readonly policyNowIso: string;
  readonly reportingExportedAt: string;
  readonly stockByPart: ReadonlyMap<string, StockLookupState>;
  readonly policy: ApprovalPolicyConfig;
  readonly expiredContractLineNumbers: readonly number[];
};

/** @deprecated Prefer `stockByPart` with {@link StockLookupState} entries. */
export type LegacyStockByPart = ReadonlyMap<string, StockItem | null>;

export function legacyStockMapToLookupStates(
  map: LegacyStockByPart
): Map<string, StockLookupState> {
  const out = new Map<string, StockLookupState>();
  for (const [partNumber, item] of map) {
    out.set(partNumber, stockLookupStateFromNullableItem(item));
  }
  return out;
}

export function evaluatePreRoutingFlags(input: PreRoutingEvaluationInput): PreRoutingFlag[] {
  const flags: PreRoutingFlag[] = [];
  const { draft, policy, policyNowIso } = input;

  const exportAgeHours = hoursBetweenEarlierAndLater(
    input.reportingExportedAt,
    policyNowIso
  );
  if (exportAgeHours > policy.reportingStalenessHours) {
    flags.push({
      kind: "stale_reporting_export",
      message: `reporting export is ${exportAgeHours.toFixed(1)}h old`
    });
  }

  for (const lineNum of input.expiredContractLineNumbers) {
    const line = draft.lines.find((l) => l.line === lineNum);
    flags.push({
      kind: "expired_contract",
      line: lineNum,
      part_number: line?.part_number,
      message: "contract price expired; using list price"
    });
  }

  for (const line of draft.lines) {
    if (line.extraction_confidence < policy.confidenceFloor) {
      flags.push({
        kind: "low_confidence",
        line: line.line,
        part_number: line.part_number,
        message: `extraction_confidence ${line.extraction_confidence}`
      });
    }

    const stock = input.stockByPart.get(line.part_number);

    if (stock === undefined || stock.kind === "not_found") {
      flags.push({
        kind: "stock_not_found",
        line: line.line,
        part_number: line.part_number
      });
      continue;
    }

    if (stock.kind === "unavailable") {
      flags.push({
        kind: "stock_api_unavailable",
        line: line.line,
        part_number: line.part_number,
        message: "stock API unavailable after retries"
      });
      continue;
    }

    const item = stock.item;
    if (isOutOfStockEverywhere(item)) {
      flags.push({
        kind: "out_of_stock",
        line: line.line,
        part_number: line.part_number
      });
    }

    const stockAgeHours = hoursBetweenEarlierAndLater(item.as_of, policyNowIso);
    if (stockAgeHours > policy.stockStalenessHours) {
      flags.push({
        kind: "stale_stock",
        line: line.line,
        part_number: line.part_number,
        message: `stock as_of is ${stockAgeHours.toFixed(1)}h old`
      });
    }
  }

  return flags;
}

export function expiredContractLineNumbersFromPricing(
  lines: readonly { line: number; contract_expired: boolean }[]
): number[] {
  return lines.filter((l) => l.contract_expired).map((l) => l.line);
}