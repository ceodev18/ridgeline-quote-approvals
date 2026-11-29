import { existsSync } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { resolveMonorepoRoot, resolvePathFromMonorepoRoot } from "../paths/monorepo-root.js";

describe("resolveMonorepoRoot", () => {
  it("locates repo root from apps/api module path", () => {
    const apiBootstrap = path.resolve(process.cwd(), "apps/api/dist/bootstrap.js");
    const root = resolveMonorepoRoot(pathToFileURL(apiBootstrap).href);
    expect(existsSync(path.join(root, "data-pack_platform", "draft_quotes.json"))).toBe(
      true
    );
    expect(
      resolvePathFromMonorepoRoot("config/approval-policy.yaml", root)
    ).toContain("config/approval-policy.yaml");
  });
});