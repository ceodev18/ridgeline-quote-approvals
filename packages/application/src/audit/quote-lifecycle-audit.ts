import {
  buildAuditEvent,
  SYSTEM_ACTOR_ID,
  SYSTEM_ACTOR_ROLE,
  type ApprovalRequest,
  type ApprovalRequestStatus,
  type DraftQuote,
  type DraftSubmissionResult,
  type JsonAuditValue
} from "@ridgeline/domain";

import type { DraftEnrichment } from "../enrichment/enrich-draft-quote.js";

export type AuditAppender = {
  append(event: ReturnType<typeof buildAuditEvent>): Promise<void>;
  nextEventId(): string;
};

function snapStatus(status: ApprovalRequestStatus): JsonAuditValue {
  return { status };
}

export async function auditDraftIngested(
  audit: AuditAppender,
  draft: DraftQuote,
  timestamp: string
): Promise<void> {
  await audit.append(
    buildAuditEvent({
      id: audit.nextEventId(),
      timestamp,
      actor_id: draft.prepared_by,
      actor_role: "quote_specialist",
      action: "draft_ingested",
      entity_type: "draft",
      entity_id: draft.draft_id,
      before: null,
      after: {
        rfq_id: draft.rfq_id,
        customer_id: draft.customer_id,
        line_count: draft.lines.length
      }
    })
  );
}

export async function auditEnrichmentCompleted(
  audit: AuditAppender,
  draftId: string,
  enrichment: DraftEnrichment,
  timestamp: string
): Promise<void> {
  await audit.append(
    buildAuditEvent({
      id: audit.nextEventId(),
      timestamp,
      actor_id: SYSTEM_ACTOR_ID,
      actor_role: SYSTEM_ACTOR_ROLE,
      action: "enrichment_completed",
      entity_type: "draft",
      entity_id: draftId,
      before: null,
      after: {
        net_total: enrichment.pricing.net_total,
        effective_discount: enrichment.pricing.effective_discount,
        pre_routing_flag_count: enrichment.pre_routing_flags.length
      }
    })
  );
}

export async function auditSubmissionOutcome(
  audit: AuditAppender,
  submission: DraftSubmissionResult,
  timestamp: string
): Promise<void> {
  if (submission.outcome === "duplicate_rejected") {
    await audit.append(
      buildAuditEvent({
        id: audit.nextEventId(),
        timestamp,
        actor_id: SYSTEM_ACTOR_ID,
        actor_role: SYSTEM_ACTOR_ROLE,
        action: "duplicate_rejected",
        entity_type: "draft",
        entity_id: submission.draft_id,
        before: null,
        after: {
          duplicate_of: submission.duplicate_of,
          approval_request_id: null
        }
      })
    );
    return;
  }

  if (submission.outcome === "created" && submission.approval_request !== null) {
    await audit.append(
      buildAuditEvent({
        id: audit.nextEventId(),
        timestamp,
        actor_id: SYSTEM_ACTOR_ID,
        actor_role: SYSTEM_ACTOR_ROLE,
        action: "approval_request_created",
        entity_type: "approval_request",
        entity_id: submission.approval_request.id,
        before: null,
        after: {
          draft_id: submission.draft_id,
          status: submission.approval_request.status,
          required_tier: submission.approval_request.required_tier
        }
      })
    );
  }
}

export async function auditSpecialistReview(
  audit: AuditAppender,
  input: {
    readonly request: ApprovalRequest;
    readonly actor_id: string;
    readonly actor_role: string;
    readonly timestamp: string;
    readonly afterStatus: ApprovalRequestStatus;
    readonly notes?: string;
  }
): Promise<void> {
  await audit.append(
    buildAuditEvent({
      id: audit.nextEventId(),
      timestamp: input.timestamp,
      actor_id: input.actor_id,
      actor_role: input.actor_role,
      action: "specialist_review_recorded",
      entity_type: "approval_request",
      entity_id: input.request.id,
      before: snapStatus(input.request.status),
      after: snapStatus(input.afterStatus),
      ...(input.notes !== undefined ? { metadata: { notes: input.notes } } : {})
    })
  );
}

export async function auditApprovalGranted(
  audit: AuditAppender,
  input: {
    readonly requestId: string;
    readonly actor_id: string;
    readonly actor_role: string;
    readonly timestamp: string;
    readonly beforeStatus: ApprovalRequestStatus;
  }
): Promise<void> {
  await audit.append(
    buildAuditEvent({
      id: audit.nextEventId(),
      timestamp: input.timestamp,
      actor_id: input.actor_id,
      actor_role: input.actor_role,
      action: "approval_granted",
      entity_type: "approval_request",
      entity_id: input.requestId,
      before: snapStatus(input.beforeStatus),
      after: snapStatus("approved")
    })
  );
  await auditStatusChange(audit, {
    requestId: input.requestId,
    actor_id: input.actor_id,
    actor_role: input.actor_role,
    timestamp: input.timestamp,
    beforeStatus: input.beforeStatus,
    afterStatus: "approved"
  });
}

export async function auditApprovalRejected(
  audit: AuditAppender,
  input: {
    readonly requestId: string;
    readonly actor_id: string;
    readonly actor_role: string;
    readonly timestamp: string;
    readonly beforeStatus: ApprovalRequestStatus;
    readonly reason?: string;
  }
): Promise<void> {
  await audit.append(
    buildAuditEvent({
      id: audit.nextEventId(),
      timestamp: input.timestamp,
      actor_id: input.actor_id,
      actor_role: input.actor_role,
      action: "approval_rejected",
      entity_type: "approval_request",
      entity_id: input.requestId,
      before: snapStatus(input.beforeStatus),
      after: snapStatus("rejected"),
      ...(input.reason !== undefined ? { metadata: { reason: input.reason } } : {})
    })
  );
  await auditStatusChange(audit, {
    requestId: input.requestId,
    actor_id: input.actor_id,
    actor_role: input.actor_role,
    timestamp: input.timestamp,
    beforeStatus: input.beforeStatus,
    afterStatus: "rejected"
  });
}

export async function auditStatusChange(
  audit: AuditAppender,
  input: {
    readonly requestId: string;
    readonly actor_id: string;
    readonly actor_role: string;
    readonly timestamp: string;
    readonly beforeStatus: ApprovalRequestStatus;
    readonly afterStatus: ApprovalRequestStatus;
  }
): Promise<void> {
  if (input.beforeStatus === input.afterStatus) {
    return;
  }
  await audit.append(
    buildAuditEvent({
      id: audit.nextEventId(),
      timestamp: input.timestamp,
      actor_id: input.actor_id,
      actor_role: input.actor_role,
      action: "status_changed",
      entity_type: "approval_request",
      entity_id: input.requestId,
      before: snapStatus(input.beforeStatus),
      after: snapStatus(input.afterStatus)
    })
  );
}