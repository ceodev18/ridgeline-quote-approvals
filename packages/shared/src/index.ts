export const PACKAGE_NAME = "@ridgeline/shared" as const;

/** Runtime configuration shape (populated by infrastructure later). */
export type AppEnvironment = {
  readonly dataPackRoot: string;
  readonly reportingDbPath: string;
  readonly stockApiBaseUrl: string;
  readonly policyNow: string;
  readonly databaseUrl: string;
  readonly port: number;
  readonly nodeEnv: "development" | "test" | "production";
};