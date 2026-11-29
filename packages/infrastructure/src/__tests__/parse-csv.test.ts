import { readFileSync } from "node:fs";
import * as path from "node:path";

import { parseCsv } from "../csv/parse-csv.js";

describe("parseCsv", () => {
  it("parses quoted product descriptions from the real products.csv header", () => {
    const file = path.resolve(process.cwd(), "data-pack_platform/reporting_db/products.csv");
    const content = readFileSync(file, "utf8");
    const rows = parseCsv(content);
    expect(rows[0]?.[0]).toBe("part_number");
    const firstData = rows[1];
    expect(firstData?.[0]).toMatch(/^RL\d+/);
    expect(firstData?.[1]).toContain("bearing");
    expect(Number(firstData?.[4])).toBeGreaterThan(0);
  });
});