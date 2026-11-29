import { readFile } from "node:fs/promises";

import type { PreRoutingFlagKind } from "@ridgeline/domain";
import {
  loadApprovalPolicyFromFile,
  resolveMonorepoRoot,
  resolvePathFromMonorepoRoot
} from "@ridgeline/infrastructure";

import { generateRoutingResultsFile } from "../cli/generate-routing-results.js";
import {
  approverIdsForDraftRouting,
  buildRoutingResultsDocument,
  challengeApproverIdForRouting,
  type RoutingResultEntry,
  type RoutingResultStatus
} from "../routing/routing-results-document.js";
import { routeApproval } from "../routing/route-approval.js";

const POLICY_NOW = "2026-10-12T09:30:00-05:00";

const REQUIRED_KEYS = [
  "draft_id",
  "status",
  "net_total",
  "effective_discount_pct",
  "approver_id",
  "specialist_review_flags",
  "duplicate_of"
] as const;

const DRAFT_ORDER = [
  "DQ-24101",
  "DQ-24102",
  "DQ-24103",
  "DQ-24104",
  "DQ-24105",
  "DQ-24106",
  "DQ-24107",
  "DQ-24108",
  "DQ-24109",
  "DQ-24110"
] as const;

const VALUES: Record<
  string,
  {
    readonly status: RoutingResultStatus;
    readonly net_total: number;
    readonly effective_discount_pct: number;
    readonly approver_id: string | null;
    readonly duplicate_of: string | null;
  }
> = {
  "DQ-24101": {
    status: "specialist_only",
    net_total: 435.36,
    effective_discount_pct: 7.97,
    approver_id: null,
    duplicate_of: null
  },
  "DQ-24102": {
    status: "approver_required",
    net_total: 132.47,
    effective_discount_pct: 18,
    approver_id: "U01",
    duplicate_of: null
  },
  "DQ-24103": {
    status: "approver_required",
    net_total: 728.7,
    effective_discount_pct: 26.23,
    approver_id: "U05",
    duplicate_of: null
  },
  "DQ-24104": {
    status: "approver_required",
    net_total: 2191,
    effective_discount_pct: 30,
    approver_id: "U05",
    duplicate_of: null
  },
  "DQ-24105": {
    status: "specialist_only",
    net_total: 471.6,
    effective_discount_pct: 4.92,
    approver_id: null,
    duplicate_of: null
  },
  "DQ-24106": {
    status: "approver_required",
    net_total: 47652.8,
    effective_discount_pct: 5,
    approver_id: "U04",
    duplicate_of: null
  },
  "DQ-24107": {
    status: "approver_required",
    net_total: 456.55,
    effective_discount_pct: 15.38,
    approver_id: "U01",
    duplicate_of: null
  },
  "DQ-24108": {
    status: "specialist_only",
    net_total: 1517.4,
    effective_discount_pct: 10,
    approver_id: null,
    duplicate_of: null
  },
  "DQ-24109": {
    status: "approver_required",
    net_total: 1410.12,
    effective_discount_pct: 18.35,
    approver_id: "U04",
    duplicate_of: null
  },
  "DQ-24110": {
    status: "duplicate",
    net_total: 132.47,
    effective_discount_pct: 18,
    approver_id: null,
    duplicate_of: "DQ-24102"
  }
};

const FLAG_REASONS: Record<string, readonly string[]> = {
  "DQ-24101": [],
  "DQ-24102": [],
  "DQ-24103": ["part not found in stock API"],
  "DQ-24104": ["stale stock reading (> 24h old)"],
  "DQ-24105": ["extraction confidence 0.62"],
  "DQ-24106": [],
  "DQ-24107": ["contract price expired"],
  "DQ-24108": ["out of stock across all warehouses"],
  "DQ-24109": [
    "extraction confidence 0.79",
    "stale stock reading (> 24h old)"
  ],
  "DQ-24110": []
};

const FLAG_KINDS: Record<string, readonly PreRoutingFlagKind[]> = {
  "DQ-24101": [],
  "DQ-24102": [],
  "DQ-24103": ["stock_not_found"],
  "DQ-24104": ["stale_stock"],
  "DQ-24105": ["low_confidence"],
  "DQ-24106": [],
  "DQ-24107": ["expired_contract"],
  "DQ-24108": ["out_of_stock"],
  "DQ-24109": ["low_confidence", "stale_stock"],
  "DQ-24110": []
};

function hasTwoDecimalPlaces(value: number): boolean {
  const scaled = Math.round(value * 100);
  return Math.abs(value * 100 - scaled) < 1e-9;
}

function assertChallengeSchema(entry: RoutingResultEntry): void {
  expect(Object.keys(entry).sort()).toEqual([...REQUIRED_KEYS].sort());
  expect(["specialist_only", "approver_required", "duplicate"]).toContain(
    entry.status
  );
  expect(
    entry.approver_id === null || typeof entry.approver_id === "string"
  ).toBe(true);
  expect(hasTwoDecimalPlaces(entry.net_total)).toBe(true);
  expect(hasTwoDecimalPlaces(entry.effective_discount_pct)).toBe(true);

  for (const flag of entry.specialist_review_flags) {
    expect(Object.keys(flag).every((k) => k === "line" || k === "reason")).toBe(
      true
    );
    expect(typeof flag.reason).toBe("string");
    if (flag.line !== undefined) {
      expect(typeof flag.line).toBe("number");
    }
  }
}

function validateEntries(entries: readonly RoutingResultEntry[]): void {
  expect(entries).toHaveLength(10);
  expect(entries.map((e) => e.draft_id)).toEqual([...DRAFT_ORDER]);

  for (const entry of entries) {
    assertChallengeSchema(entry);

    const expected = VALUES[entry.draft_id]!;
    expect(entry.status).toBe(expected.status);
    expect(entry.net_total).toBe(expected.net_total);
    expect(entry.effective_discount_pct).toBe(expected.effective_discount_pct);
    expect(entry.approver_id).toBe(expected.approver_id);
    expect(entry.duplicate_of).toBe(expected.duplicate_of);

    expect(entry.specialist_review_flags.map((f) => f.reason).sort()).toEqual(
      [...FLAG_REASONS[entry.draft_id]!].sort()
    );
    expect(entry.specialist_review_flags).toHaveLength(
      FLAG_KINDS[entry.draft_id]!.length
    );
  }
}

describe("outputs/routing_results.json", () => {
  const repoRoot = resolveMonorepoRoot();
  const dataPackRoot = resolvePathFromMonorepoRoot("data-pack_platform", repoRoot);
  const policyFile = resolvePathFromMonorepoRoot("config/approval-policy.yaml", repoRoot);
  const outputFile = resolvePathFromMonorepoRoot(
    "outputs/routing_results.json",
    repoRoot
  );

  it("buildRoutingResultsDocument returns challenge schema for all 10 drafts", async () => {
    const policy = await loadApprovalPolicyFromFile(policyFile);
    const results = await buildRoutingResultsDocument({
      dataPackRoot,
      policyFile,
      policyNowIso: POLICY_NOW,
      policy
    });
    expect(Array.isArray(results)).toBe(true);
    validateEntries(results);
  });

  it("generate:routing-results writes a root JSON array matching the schema", async () => {
    const { outputPath, draftCount } = await generateRoutingResultsFile({
      outputFile
    });
    expect(draftCount).toBe(10);
    expect(outputPath).toBe(outputFile);

    const text = await readFile(outputFile, "utf8");
    const parsed = JSON.parse(text) as unknown;
    expect(Array.isArray(parsed)).toBe(true);
    validateEntries(parsed as RoutingResultEntry[]);
  });

  it("approver_id is null unless additional approver is required", async () => {
    const policy = await loadApprovalPolicyFromFile(policyFile);
    const results = await buildRoutingResultsDocument({
      dataPackRoot,
      policyFile,
      policyNowIso: POLICY_NOW,
      policy
    });

    const { createDataPackReaders } = await import("@ridgeline/infrastructure");
    const readers = createDataPackReaders(dataPackRoot);
    const snapshot = await readers.reporting.load();
    const drafts = await readers.drafts.loadAll();

    for (const entry of results) {
      if (entry.status === "duplicate") {
        expect(entry.approver_id).toBeNull();
        continue;
      }
      const draft = drafts.find((d) => d.draft_id === entry.draft_id)!;
      const customer = snapshot.customers.find(
        (c) => c.customer_id === draft.customer_id
      )!;

      const routing = routeApproval({
        draft,
        pricing: {
          list_total: 0,
          subtotal_before_header_discount: 0,
          proposed_discount_pct: draft.proposed_discount_pct,
          net_total: entry.net_total,
          effective_discount: entry.effective_discount_pct / 100,
          lines: []
        },
        customerRegion: customer.region,
        approvers: snapshot.approvers,
        policy,
        policyNowIso: POLICY_NOW
      });

      expect(entry.approver_id).toBe(
        challengeApproverIdForRouting(routing.additional_tier, routing.slots)
      );
      expect(approverIdsForDraftRouting(
        draft,
        {
          list_total: 0,
          subtotal_before_header_discount: 0,
          proposed_discount_pct: draft.proposed_discount_pct,
          net_total: entry.net_total,
          effective_discount: entry.effective_discount_pct / 100,
          lines: []
        },
        customer.region,
        snapshot.approvers,
        policy,
        POLICY_NOW
      ).length).toBe(entry.status === "specialist_only" ? 1 : 2);
    }
  });
});