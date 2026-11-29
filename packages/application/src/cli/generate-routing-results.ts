import { mkdir, writeFile } from "node:fs/promises";
import * as path from "node:path";

import {
  resolveMonorepoRoot,
  resolvePathFromMonorepoRoot
} from "@ridgeline/infrastructure";

import { buildRoutingResultsDocument } from "../routing/routing-results-document.js";

const DEFAULT_POLICY_NOW = "2026-10-12T09:30:00-05:00";

export type GenerateRoutingResultsOptions = {
  readonly outputFile?: string;
  readonly dataPackRoot?: string;
  readonly policyFile?: string;
  readonly policyNowIso?: string;
};

export async function generateRoutingResultsFile(
  options: GenerateRoutingResultsOptions = {}
): Promise<{ readonly outputPath: string; readonly draftCount: number }> {
  const repoRoot = resolveMonorepoRoot();
  const dataPackRoot =
    options.dataPackRoot ??
    process.env.DATA_PACK_ROOT ??
    resolvePathFromMonorepoRoot("data-pack_platform", repoRoot);
  const policyFile =
    options.policyFile ??
    resolvePathFromMonorepoRoot("config/approval-policy.yaml", repoRoot);
  const policyNowIso = options.policyNowIso ?? process.env.POLICY_NOW ?? DEFAULT_POLICY_NOW;
  const outputPath =
    options.outputFile ??
    resolvePathFromMonorepoRoot("outputs/routing_results.json", repoRoot);

  const results = await buildRoutingResultsDocument({
    dataPackRoot,
    policyFile,
    policyNowIso
  });

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(results, null, 2)}\n`, "utf8");

  return {
    outputPath,
    draftCount: results.length
  };
}