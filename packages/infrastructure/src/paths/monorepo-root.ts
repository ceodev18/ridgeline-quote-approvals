import { existsSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/** Finds the workspace root whether cwd is repo root or `apps/api`. */
export function resolveMonorepoRoot(startFromModuleUrl?: string): string {
  let dir = startFromModuleUrl
    ? path.dirname(fileURLToPath(startFromModuleUrl))
    : process.cwd();

  for (let depth = 0; depth < 8; depth += 1) {
    const hasWorkspace = existsSync(path.join(dir, "pnpm-workspace.yaml"));
    const hasDataPack = existsSync(path.join(dir, "data-pack_platform"));
    if (hasWorkspace && hasDataPack) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return process.cwd();
}

export function resolvePathFromMonorepoRoot(
  relativeOrAbsolute: string,
  repoRoot?: string
): string {
  const root = repoRoot ?? resolveMonorepoRoot();
  if (path.isAbsolute(relativeOrAbsolute)) {
    return relativeOrAbsolute;
  }
  return path.resolve(root, relativeOrAbsolute);
}