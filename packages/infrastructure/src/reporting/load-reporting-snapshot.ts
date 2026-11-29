import type {
  Approver,
  ApproverRole,
  ContractPrice,
  Customer,
  CustomerRegion,
  PricingTier,
  Product,
  ProductStatus,
  ReportingExportMetadata,
  ReportingSnapshot,
  ReportingSnapshotReader
} from "@ridgeline/domain";

import { csvRowsToRecords, parseCsv } from "../csv/parse-csv.js";
import type { DataPackPaths } from "../datapack/paths.js";
import { readTextFileUtf8 } from "../io/read-text.js";

function emptyToNull(value: string): string | null {
  return value.trim() === "" ? null : value;
}

function parseProduct(record: Record<string, string>): Product {
  return {
    part_number: record.part_number ?? "",
    description: record.description ?? "",
    category: record.category ?? "",
    unit: record.unit ?? "",
    list_price: Number(record.list_price),
    status: record.status as ProductStatus,
    replaced_by: emptyToNull(record.replaced_by ?? ""),
    primary_warehouse: emptyToNull(record.primary_warehouse ?? "")
  };
}

function parseCustomer(record: Record<string, string>): Customer {
  return {
    customer_id: record.customer_id ?? "",
    name: record.name ?? "",
    region: record.region as CustomerRegion,
    pricing_tier: record.pricing_tier as PricingTier
  };
}

function parseContractPrice(record: Record<string, string>): ContractPrice {
  return {
    customer_id: record.customer_id ?? "",
    part_number: record.part_number ?? "",
    contract_price: Number(record.contract_price),
    valid_from: record.valid_from ?? "",
    valid_to: record.valid_to ?? ""
  };
}

function parseApprover(record: Record<string, string>): Approver {
  return {
    approver_id: record.approver_id ?? "",
    name: record.name ?? "",
    role: record.role as ApproverRole,
    region: record.region as Approver["region"],
    backup_approver_id: emptyToNull(record.backup_approver_id ?? ""),
    out_of_office_from: emptyToNull(record.out_of_office_from ?? ""),
    out_of_office_to: emptyToNull(record.out_of_office_to ?? "")
  };
}

export async function loadReportingSnapshotFromPaths(
  paths: DataPackPaths
): Promise<ReportingSnapshot> {
  const [productsText, customersText, contractsText, approversText, metadataText] =
    await Promise.all([
      readTextFileUtf8(paths.productsCsv),
      readTextFileUtf8(paths.customersCsv),
      readTextFileUtf8(paths.contractPricesCsv),
      readTextFileUtf8(paths.approversCsv),
      readTextFileUtf8(paths.exportMetadataFile)
    ]);

  const metadata = JSON.parse(metadataText) as ReportingExportMetadata;

  const products = csvRowsToRecords(parseCsv(productsText), parseProduct);
  const customers = csvRowsToRecords(parseCsv(customersText), parseCustomer);
  const contractPrices = csvRowsToRecords(parseCsv(contractsText), parseContractPrice);
  const approvers = csvRowsToRecords(parseCsv(approversText), parseApprover);

  return {
    metadata,
    products,
    customers,
    contractPrices,
    approvers
  };
}

export class FileReportingSnapshotReader implements ReportingSnapshotReader {
  constructor(private readonly paths: DataPackPaths) {}

  load(): Promise<ReportingSnapshot> {
    return loadReportingSnapshotFromPaths(this.paths);
  }
}