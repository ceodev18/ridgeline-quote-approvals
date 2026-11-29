import * as path from "node:path";

export type DataPackPaths = {
  readonly root: string;
  readonly draftQuotesFile: string;
  readonly stockFixtureFile: string;
  readonly reportingDbDir: string;
  readonly productsCsv: string;
  readonly customersCsv: string;
  readonly contractPricesCsv: string;
  readonly approversCsv: string;
  readonly exportMetadataFile: string;
};

export function resolveDataPackPaths(dataPackRoot: string): DataPackPaths {
  const root = path.resolve(dataPackRoot);
  const reportingDbDir = path.join(root, "reporting_db");
  return {
    root,
    draftQuotesFile: path.join(root, "draft_quotes.json"),
    stockFixtureFile: path.join(root, "stock_fixture.json"),
    reportingDbDir,
    productsCsv: path.join(reportingDbDir, "products.csv"),
    customersCsv: path.join(reportingDbDir, "customers.csv"),
    contractPricesCsv: path.join(reportingDbDir, "contract_prices.csv"),
    approversCsv: path.join(reportingDbDir, "approvers.csv"),
    exportMetadataFile: path.join(reportingDbDir, "export_metadata.json")
  };
}