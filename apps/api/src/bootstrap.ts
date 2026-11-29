import { QuoteApprovalService } from "@ridgeline/application";
import {
  AppendOnlyAuditLog,
  createDataPackReaders,
  FileStockReadModel,
  loadApprovalPolicyFromFile,
  loadEnvFromProcess,
  loadReportingSnapshotFromPaths,
  resolveMonorepoRoot,
  resolvePathFromMonorepoRoot,
  StockApiClient
} from "@ridgeline/infrastructure";

export type ApiContext = {
  readonly service: QuoteApprovalService;
  readonly policyNowIso: string;
};

export async function createApiContext(
  options?: {
    readonly dataPackRoot?: string;
    readonly policyNowIso?: string;
    readonly useHttpStock?: boolean;
    readonly stockApiBaseUrl?: string;
  }
): Promise<ApiContext> {
  const env = loadEnvFromProcess();
  const repoRoot = resolveMonorepoRoot();
  const dataPackRoot = resolvePathFromMonorepoRoot(
    options?.dataPackRoot ?? env.dataPackRoot ?? "data-pack_platform",
    repoRoot
  );
  const policyNowIso =
    options?.policyNowIso ??
    env.policyNow ??
    "2026-10-12T09:30:00-05:00";

  const readers = createDataPackReaders(dataPackRoot);
  const snapshot = await loadReportingSnapshotFromPaths(readers.paths);
  const policyFile = resolvePathFromMonorepoRoot(
    "config/approval-policy.yaml",
    repoRoot
  );
  const policy = await loadApprovalPolicyFromFile(policyFile);

  const useHttp =
    options?.useHttpStock ??
    process.env.STOCK_USE_HTTP === "true";
  const stock = useHttp
    ? new StockApiClient({
        baseUrl:
          options?.stockApiBaseUrl ??
          env.stockApiBaseUrl ??
          "http://localhost:8080",
        timeoutMs: 5_000,
        maxRetries: 3
      })
    : new FileStockReadModel(readers.paths);

  const audit = new AppendOnlyAuditLog();
  const service = new QuoteApprovalService(
    snapshot,
    policy,
    policyNowIso,
    stock,
    audit
  );

  return { service, policyNowIso };
}