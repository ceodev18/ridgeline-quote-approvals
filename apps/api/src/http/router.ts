import type { IncomingMessage, ServerResponse } from "node:http";

import type { DraftQuote } from "@ridgeline/domain";
import type { QuoteApprovalService } from "@ridgeline/application";

import {
  assertCanActOnApproval,
  ForbiddenError,
  NotFoundError,
  parseActorHeaders,
  UnauthorizedError
} from "../auth/rbac.js";
import { readJsonBody, sendJson } from "./json.js";

type RouteContext = {
  readonly service: QuoteApprovalService;
};

export async function handleHttpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RouteContext
): Promise<void> {
  try {
    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;

    if (method === "GET" && path === "/health") {
      sendJson(res, 200, { status: "ok" });
      return;
    }

    if (method === "POST" && path === "/v1/drafts") {
      const body = await readJsonBody<{ draft?: DraftQuote } & DraftQuote>(req);
      const draft: DraftQuote =
        body.draft !== undefined
          ? body.draft
          : (body as DraftQuote);
      const result = await ctx.service.ingestDraft(draft);
      sendJson(res, result.submission.outcome === "duplicate_rejected" ? 409 : 201, {
        draft_id: result.submission.draft_id,
        outcome: result.submission.outcome,
        duplicate_of: result.submission.duplicate_of,
        approval_request_id: result.submission.approval_request?.id ?? null,
        enrichment: {
          net_total: result.enrichment.pricing.net_total,
          effective_discount: result.enrichment.pricing.effective_discount,
          pre_routing_flags: result.enrichment.pre_routing_flags
        }
      });
      return;
    }

    if (method === "GET" && path === "/v1/approvals") {
      const pending = ctx.service.listPendingApprovals();
      sendJson(res, 200, {
        items: pending.map((item) => ({
          id: item.id,
          draft_id: item.draft.draft_id,
          status: item.status,
          required_tier: item.required_tier,
          assignees: item.required_approvers.map((slot) => ({
            approver_id: slot.approver_id,
            tier: slot.tier,
            role: slot.role
          })),
          pre_routing_flag_count: item.pre_routing_flags.length
        }))
      });
      return;
    }

    const approveMatch = path.match(/^\/v1\/approvals\/([^/]+)\/approve$/);
    if (method === "POST" && approveMatch !== null) {
      const approvalId = decodeURIComponent(approveMatch[1]!);
      const actor = parseActorHeaders(normalizeHeaders(req.headers));
      const request = ctx.service.getApprovalRequest(approvalId);
      if (request === undefined) {
        throw new NotFoundError(`approval ${approvalId} not found`);
      }
      assertCanActOnApproval(request, actor, "approve");
      const updated = await ctx.service.approve(approvalId, actor);
      sendJson(res, 200, { approval_request: updated });
      return;
    }

    const rejectMatch = path.match(/^\/v1\/approvals\/([^/]+)\/reject$/);
    if (method === "POST" && rejectMatch !== null) {
      const approvalId = decodeURIComponent(rejectMatch[1]!);
      const actor = parseActorHeaders(normalizeHeaders(req.headers));
      const body = await readJsonBody<{ reason?: string }>(req);
      const request = ctx.service.getApprovalRequest(approvalId);
      if (request === undefined) {
        throw new NotFoundError(`approval ${approvalId} not found`);
      }
      assertCanActOnApproval(request, actor, "reject");
      const updated = await ctx.service.reject(approvalId, actor, body.reason);
      sendJson(res, 200, { approval_request: updated });
      return;
    }

    const auditMatch = path.match(/^\/v1\/audit\/([^/]+)$/);
    if (method === "GET" && auditMatch !== null) {
      const entityId = decodeURIComponent(auditMatch[1]!);
      const events = ctx.service.getAuditTrail(entityId);
      sendJson(res, 200, { entity_id: entityId, events });
      return;
    }

    sendJson(res, 404, { error: "not_found", path });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      sendJson(res, 401, { error: error.message });
      return;
    }
    if (error instanceof ForbiddenError) {
      sendJson(res, 403, { error: error.message });
      return;
    }
    if (error instanceof NotFoundError) {
      sendJson(res, 404, { error: error.message });
      return;
    }
    sendJson(res, 500, {
      error: "internal_error",
      message: error instanceof Error ? error.message : "unknown"
    });
  }
}

function normalizeHeaders(
  headers: IncomingMessage["headers"]
): Record<string, string | string[] | undefined> {
  const out: Record<string, string | string[] | undefined> = {};
  for (const [key, value] of Object.entries(headers)) {
    out[key.toLowerCase()] = value;
  }
  return out;
}