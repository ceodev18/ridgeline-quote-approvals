import { generateRoutingResultsFile } from "./generate-routing-results.js";

async function main(): Promise<void> {
  const { outputPath, draftCount } = await generateRoutingResultsFile();
  console.log(`Wrote ${draftCount} routing results to ${outputPath}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});