import type { ContractPrice, Product, QuotePricingTotals, ResolvedLinePrice } from "./reporting.js";
import { contractKey, indexContractPrices, indexProductsByPartNumber } from "./indexes.js";
import { roundMoney } from "./money.js";
import type { DraftQuote } from "../quote/draft-quote.js";
import { isContractValidOnDate, policyDateFromIso } from "../time/policy-date.js";

export type PricingCatalog = {
  readonly products: readonly Product[];
  readonly contractPrices: readonly ContractPrice[];
};

export function calculateQuotePricing(
  draft: DraftQuote,
  catalog: PricingCatalog,
  policyNowIso: string
): QuotePricingTotals {
  const policyDate = policyDateFromIso(policyNowIso);
  const products = indexProductsByPartNumber(catalog.products);
  const contracts = indexContractPrices(catalog.contractPrices);

  const discountFactor = 1 - draft.proposed_discount_pct / 100;

  let listTotal = 0;
  let subtotalBeforeHeaderDiscount = 0;
  let netTotalAccumulator = 0;
  const lines: ResolvedLinePrice[] = [];

  for (const line of draft.lines) {
    const product = products.get(line.part_number);
    if (product === undefined) {
      throw new Error(`unknown part_number ${line.part_number} for draft ${draft.draft_id}`);
    }

    const listUnit = product.list_price;
    const lineList = listUnit * line.quantity;
    listTotal += lineList;

    const contract = contracts.get(contractKey(draft.customer_id, line.part_number));
    let appliedUnit = listUnit;
    let basis: ResolvedLinePrice["basis"] = "list";
    let contractExpired = false;

    if (contract !== undefined) {
      const valid = isContractValidOnDate(
        contract.valid_from,
        contract.valid_to,
        policyDate
      );
      if (valid) {
        appliedUnit = contract.contract_price;
        basis = "contract";
      } else {
        contractExpired = true;
      }
    }

    subtotalBeforeHeaderDiscount += appliedUnit * line.quantity;
    const discountedUnit = roundMoney(appliedUnit * discountFactor);
    netTotalAccumulator += discountedUnit * line.quantity;

    lines.push({
      line: line.line,
      part_number: line.part_number,
      quantity: line.quantity,
      list_unit_price: listUnit,
      applied_unit_price: appliedUnit,
      basis,
      contract_expired: contractExpired
    });
  }

  const netTotal = roundMoney(netTotalAccumulator);
  const listRounded = roundMoney(listTotal);
  const effectiveDiscount =
    listRounded === 0
      ? 0
      : roundMoney((1 - netTotal / listRounded) * 100) / 100;

  return {
    list_total: listRounded,
    subtotal_before_header_discount: roundMoney(subtotalBeforeHeaderDiscount),
    proposed_discount_pct: draft.proposed_discount_pct,
    net_total: netTotal,
    effective_discount: effectiveDiscount,
    lines
  };
}