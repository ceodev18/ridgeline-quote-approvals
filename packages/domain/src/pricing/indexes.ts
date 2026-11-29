import type { ContractPrice, Product } from "./reporting.js";

export function indexProductsByPartNumber(
  products: readonly Product[]
): ReadonlyMap<string, Product> {
  return new Map(products.map((p) => [p.part_number, p]));
}

export function contractKey(customerId: string, partNumber: string): string {
  return `${customerId}\t${partNumber}`;
}

export function indexContractPrices(
  contractPrices: readonly ContractPrice[]
): ReadonlyMap<string, ContractPrice> {
  return new Map(
    contractPrices.map((c) => [contractKey(c.customer_id, c.part_number), c])
  );
}