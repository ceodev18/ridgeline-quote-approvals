import type { DraftQuoteReader, ReportingSnapshotReader, StockReadModel } from "@ridgeline/domain";

import { FileDraftQuoteReader } from "../drafts/load-draft-quotes.js";
import { FileReportingSnapshotReader } from "../reporting/load-reporting-snapshot.js";
import { FileStockReadModel } from "../stock/file-stock-read-model.js";
import { resolveDataPackPaths, type DataPackPaths } from "./paths.js";

export type DataPackReaders = {
  readonly paths: DataPackPaths;
  readonly reporting: ReportingSnapshotReader;
  readonly drafts: DraftQuoteReader;
  readonly stock: StockReadModel;
};

export function createDataPackReaders(dataPackRoot: string): DataPackReaders {
  const paths = resolveDataPackPaths(dataPackRoot);
  return {
    paths,
    reporting: new FileReportingSnapshotReader(paths),
    drafts: new FileDraftQuoteReader(paths),
    stock: new FileStockReadModel(paths)
  };
}