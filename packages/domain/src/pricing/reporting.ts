export type CustomerRegion = "West" | "Central" | "East";

export type PricingTier = "contract" | "standard";

export type ProductStatus = "active" | "discontinued";

export type Customer = {
  readonly customer_id: string;
  readonly name: string;
  readonly region: CustomerRegion;
  readonly pricing_tier: PricingTier;
};

export type Product = {
  readonly part_number: string;
  readonly description: string;
  readonly category: string;
  readonly unit: string;
  readonly list_price: number;
  readonly status: ProductStatus;
  readonly replaced_by: string | null;
  readonly primary_warehouse: string | null;
};

export type ContractPrice = {
  readonly customer_id: string;
  readonly part_number: string;
  readonly contract_price: number;
  readonly valid_from: string;
  readonly valid_to: string;
};

export type ApproverRole =
  | "quote_specialist"
  | "regional_manager"
  | "vp_sales"
  | "sales_operations_director";

export type Approver = {
  readonly approver_id: string;
  readonly name: string;
  readonly role: ApproverRole;
  readonly region: CustomerRegion | "ALL";
  readonly backup_approver_id: string | null;
  readonly out_of_office_from: string | null;
  readonly out_of_office_to: string | null;
};

export type ReportingExportMetadata = {
  readonly source: string;
  readonly exported_at: string;
  readonly tables: readonly string[];
  readonly note: string;
};

export type ReportingSnapshot = {
  readonly metadata: ReportingExportMetadata;
  readonly products: readonly Product[];
  readonly customers: readonly Customer[];
  readonly contractPrices: readonly ContractPrice[];
  readonly approvers: readonly Approver[];
};

/** Resolved unit price before header discount (contract vs list). */
export type LinePriceBasis = "contract" | "list";

export type ResolvedLinePrice = {
  readonly line: number;
  readonly part_number: string;
  readonly quantity: number;
  readonly list_unit_price: number;
  readonly applied_unit_price: number;
  readonly basis: LinePriceBasis;
  readonly contract_expired: boolean;
};

export type QuotePricingTotals = {
  readonly list_total: number;
  readonly subtotal_before_header_discount: number;
  readonly proposed_discount_pct: number;
  readonly net_total: number;
  readonly effective_discount: number;
  readonly lines: readonly ResolvedLinePrice[];
};