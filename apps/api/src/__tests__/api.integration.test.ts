import * as path from "node:path";

import type { DraftQuote } from "@ridgeline/domain";

import { createApiContext } from "../bootstrap.js";
import { injectRequest } from "../server.js";

const DATA_PACK_ROOT = path.resolve(process.cwd(), "data-pack_platform");

async function loadDraft(draftId: string): Promise<DraftQuote> {
  const { createDataPackReaders } = await import("@ridgeline/infrastructure");
  const readers = createDataPackReaders(DATA_PACK_ROOT);
  const draft = (await readers.drafts.loadAll()).find((d) => d.draft_id === draftId);
  if (draft === undefined) {
    throw new Error(`missing draft ${draftId}`);
  }
  return draft;
}

describe("REST API integration", () => {
  const policyNow = "2026-10-12T09:30:00-05:00";

  it("POST /v1/drafts ingests DQ-24101 and lists pending approval", async () => {
    const { service } = await createApiContext({
      dataPackRoot: DATA_PACK_ROOT,
      policyNowIso: policyNow
    });
    const draft = await loadDraft("DQ-24101");

    const created = await injectRequest(service, "POST", "/v1/drafts", { body: draft });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      draft_id: "DQ-24101",
      outcome: "created",
      approval_request_id: "AR-DQ-24101"
    });

    const list = await injectRequest(service, "GET", "/v1/approvals");
    expect(list.status).toBe(200);
    const items = (list.body as { items: { id: string }[] }).items;
    expect(items.some((item) => item.id === "AR-DQ-24101")).toBe(true);
  });

  it("approves specialist-only quote with specialist role and records audit", async () => {
    const { service } = await createApiContext({
      dataPackRoot: DATA_PACK_ROOT,
      policyNowIso: policyNow
    });
    const draft = await loadDraft("DQ-24101");
    await injectRequest(service, "POST", "/v1/drafts", { body: draft });

    const approved = await injectRequest(
      service,
      "POST",
      "/v1/approvals/AR-DQ-24101/approve",
      {
        headers: {
          "X-Actor-Id": "S01",
          "X-Actor-Role": "quote_specialist"
        }
      }
    );
    expect(approved.status).toBe(200);
    expect(
      (approved.body as { approval_request: { status: string } }).approval_request.status
    ).toBe("approved");

    const audit = await injectRequest(service, "GET", "/v1/audit/AR-DQ-24101");
    const actions = (
      audit.body as { events: { action: string }[] }
    ).events.map((event) => event.action);
    expect(actions).toContain("approval_request_created");
    expect(actions).toContain("approval_granted");
  });

  it("rejects regional quote flow with manager RBAC", async () => {
    const { service } = await createApiContext({
      dataPackRoot: DATA_PACK_ROOT,
      policyNowIso: policyNow
    });
    const draft = await loadDraft("DQ-24102");
    await injectRequest(service, "POST", "/v1/drafts", { body: draft });

    const forbidden = await injectRequest(
      service,
      "POST",
      "/v1/approvals/AR-DQ-24102/approve",
      {
        headers: {
          "X-Actor-Id": "U01",
          "X-Actor-Role": "regional_manager"
        }
      }
    );
    expect(forbidden.status).toBe(403);

    await injectRequest(service, "POST", "/v1/approvals/AR-DQ-24102/approve", {
      headers: {
        "X-Actor-Id": "S02",
        "X-Actor-Role": "quote_specialist"
      }
    });

    const rejected = await injectRequest(
      service,
      "POST",
      "/v1/approvals/AR-DQ-24102/reject",
      {
        headers: {
          "X-Actor-Id": "U01",
          "X-Actor-Role": "regional_manager"
        },
        body: { reason: "discount" }
      }
    );
    expect(rejected.status).toBe(200);
    expect(
      (rejected.body as { approval_request: { status: string } }).approval_request.status
    ).toBe("rejected");
  });

  it("returns 409 duplicate for DQ-24110 after DQ-24102", async () => {
    const { service } = await createApiContext({
      dataPackRoot: DATA_PACK_ROOT,
      policyNowIso: policyNow
    });
    await injectRequest(service, "POST", "/v1/drafts", {
      body: await loadDraft("DQ-24102")
    });
    const dupe = await injectRequest(service, "POST", "/v1/drafts", {
      body: await loadDraft("DQ-24110")
    });
    expect(dupe.status).toBe(409);
    expect(dupe.body).toMatchObject({
      duplicate_of: "DQ-24102",
      approval_request_id: null
    });

    const audit = await injectRequest(service, "GET", "/v1/audit/DQ-24110");
    expect(
      (audit.body as { events: { action: string }[] }).events.some(
        (event) => event.action === "duplicate_rejected"
      )
    ).toBe(true);
  });

  it("requires auth headers for approve", async () => {
    const { service } = await createApiContext({
      dataPackRoot: DATA_PACK_ROOT,
      policyNowIso: policyNow
    });
    const unauthorized = await injectRequest(
      service,
      "POST",
      "/v1/approvals/AR-DQ-24101/approve"
    );
    expect(unauthorized.status).toBe(401);
  });
});