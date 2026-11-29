import type {
  ApprovalRequest,
  ApprovalRequestStatus,
  ApproverRole
} from "@ridgeline/domain";

import type { ApprovalRequestStore } from "../submission/approval-request-store.js";
import {
  auditApprovalGranted,
  auditApprovalRejected,
  auditSpecialistReview,
  type AuditAppender
} from "./quote-lifecycle-audit.js";

function nextStatusAfterSpecialistReview(
  request: ApprovalRequest
): ApprovalRequestStatus {
  if (request.pre_routing_flags.length > 0) {
    return "pending_specialist";
  }
  if (request.required_tier === "specialist_only") {
    return "pending_specialist";
  }
  if (request.required_tier === "regional_manager") {
    return "pending_regional";
  }
  return "pending_vp";
}

export async function recordSpecialistReview(
  store: ApprovalRequestStore,
  audit: AuditAppender,
  input: {
    readonly draftId: string;
    readonly actor_id: string;
    readonly actor_role: ApproverRole | "quote_specialist";
    readonly timestamp: string;
    readonly notes?: string;
  }
): Promise<ApprovalRequest | undefined> {
  const current = store.getByDraftId(input.draftId);
  if (current === undefined) {
    return undefined;
  }
  const afterStatus = nextStatusAfterSpecialistReview(current);
  const updated: ApprovalRequest = {
    ...current,
    status: afterStatus,
    updated_at: input.timestamp
  };
  store.replace(updated);
  await auditSpecialistReview(audit, {
    request: current,
    actor_id: input.actor_id,
    actor_role: input.actor_role,
    timestamp: input.timestamp,
    afterStatus,
    notes: input.notes
  });
  return updated;
}

export async function recordApprovalGrant(
  store: ApprovalRequestStore,
  audit: AuditAppender,
  input: {
    readonly draftId: string;
    readonly actor_id: string;
    readonly actor_role: string;
    readonly timestamp: string;
  }
): Promise<ApprovalRequest | undefined> {
  const current = store.getByDraftId(input.draftId);
  if (current === undefined) {
    return undefined;
  }
  const before = current.status;
  const updated: ApprovalRequest = {
    ...current,
    status: "approved",
    updated_at: input.timestamp
  };
  store.replace(updated);
  await auditApprovalGranted(audit, {
    requestId: current.id,
    actor_id: input.actor_id,
    actor_role: input.actor_role,
    timestamp: input.timestamp,
    beforeStatus: before
  });
  return updated;
}

export async function recordApprovalRejection(
  store: ApprovalRequestStore,
  audit: AuditAppender,
  input: {
    readonly draftId: string;
    readonly actor_id: string;
    readonly actor_role: string;
    readonly timestamp: string;
    readonly reason?: string;
  }
): Promise<ApprovalRequest | undefined> {
  const current = store.getByDraftId(input.draftId);
  if (current === undefined) {
    return undefined;
  }
  const before = current.status;
  const updated: ApprovalRequest = {
    ...current,
    status: "rejected",
    updated_at: input.timestamp
  };
  store.replace(updated);
  await auditApprovalRejected(audit, {
    requestId: current.id,
    actor_id: input.actor_id,
    actor_role: input.actor_role,
    timestamp: input.timestamp,
    beforeStatus: before,
    reason: input.reason
  });
  return updated;
}