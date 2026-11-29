import type { ReportingSnapshot } from "../pricing/reporting.js";

export interface ReportingSnapshotReader {
  load(): Promise<ReportingSnapshot>;
}