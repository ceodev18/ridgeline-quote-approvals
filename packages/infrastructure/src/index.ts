export { AppendOnlyAuditLog } from "./audit/append-only-audit-log.js";
export {
  resolveMonorepoRoot,
  resolvePathFromMonorepoRoot
} from "./paths/monorepo-root.js";
export { loadApprovalPolicyFromFile } from "./config/load-approval-policy.js";
export { createDataPackReaders, type DataPackReaders } from "./datapack/create-readers.js";
export { resolveDataPackPaths, type DataPackPaths } from "./datapack/paths.js";
export { csvRowsToRecords, parseCsv } from "./csv/parse-csv.js";
export {
  FileDraftQuoteReader,
  loadDraftQuotesFromPaths
} from "./drafts/load-draft-quotes.js";
export { readTextFileUtf8 } from "./io/read-text.js";
export {
  FileReportingSnapshotReader,
  loadReportingSnapshotFromPaths
} from "./reporting/load-reporting-snapshot.js";
export { chunkArray } from "./stock/chunk-array.js";
export {
  StockApiClient,
  type FetchLike,
  type SleepFn,
  type StockApiClientConfig
} from "./stock/stock-api-client.js";
export { STOCK_API_BATCH_MAX } from "./stock/stock-api-constants.js";
export {
  FileStockReadModel,
  loadStockFixtureFromPaths,
  type StockFixture
} from "./stock/file-stock-read-model.js";

import type { AppEnvironment } from "@ridgeline/shared";

/** Reads process env into a typed config object (no validation yet). */
export function loadEnvFromProcess(
  env: NodeJS.ProcessEnv = process.env
): Partial<AppEnvironment> {
  const port = env.PORT !== undefined ? Number(env.PORT) : undefined;
  return {
    dataPackRoot: env.DATA_PACK_ROOT,
    reportingDbPath: env.REPORTING_DB_PATH,
    stockApiBaseUrl: env.STOCK_API_BASE_URL,
    policyNow: env.POLICY_NOW,
    databaseUrl: env.DATABASE_URL,
    port: Number.isFinite(port) ? port : undefined,
    nodeEnv: env.NODE_ENV as AppEnvironment["nodeEnv"] | undefined
  };
}