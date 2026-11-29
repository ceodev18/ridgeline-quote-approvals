import type {
  ApprovalPolicyConfig,
  ApprovalRequest,
  Approver,
  AuditEvent,
  CustomerRegion,
  DraftQuote,
  ReportingSnapshot,
  StockLookupState,
  StockReadModel
} from "@ridgeline/domain";
import type { AuditLogReader } from "@ridgeline/domain";

import { processDraftWithAudit, type ProcessDraftWithAuditResult } from "../audit/process-draft-with-audit.js";
import {
  recordApprovalGrant,
  recordApprovalRejection,
  recordSpecialistReview
} from "../audit/approval-decisions.js";
import type { AuditAppender } from "../audit/quote-lifecycle-audit.js";
import { ApprovalRequestStore } from "../submission/approval-request-store.js";

export type ActorContext = {
  readonly actor_id: string;
  readonly actor_role: string;
};

export type AuditPort = AuditAppender & AuditLogReader;

export class QuoteApprovalService {
  readonly store = new ApprovalRequestStore();

  constructor(
    private readonly snapshot: ReportingSnapshot,
    private readonly policy: ApprovalPolicyConfig,
    private readonly policyNowIso: string,
    private readonly stock: StockReadModel,
    readonly audit: AuditPort
  ) {}

  private customerRegion(customerId: string): CustomerRegion {
    const customer = this.snapshot.customers.find((c) => c.customer_id === customerId);
    if (customer === undefined) {
      throw new Error(`unknown customer_id ${customerId}`);
    }
    return customer.region;
  }

  private async stockByPartForDraft(
    draft: DraftQuote
  ): Promise<Map<string, StockLookupState>> {
    const parts = [...new Set(draft.lines.map((line) => line.part_number))];
    if ("resolvePartNumbers" in this.stock) {
      const client = this.stock as StockReadModel & {
        resolvePartNumbers: (p: readonly string[]) => Promise<Map<string, StockLookupState>>;
      };
      return client.resolvePartNumbers(parts);
    }
    const map = new Map<string, StockLookupState>();
    for (const part of parts) {
      const item = await this.stock.getByPartNumber(part);
      map.set(
        part,
        item === null ? { kind: "not_found" } : { kind: "found", item }
      );
    }
    return map;
  }

  async ingestDraft(draft: DraftQuote): Promise<ProcessDraftWithAuditResult> {
    return processDraftWithAudit({
      draft,
      catalog: {
        products: this.snapshot.products,
        contractPrices: this.snapshot.contractPrices
      },
      stockByPart: await this.stockByPartForDraft(draft),
      reportingExportedAt: this.snapshot.metadata.exported_at,
      customerRegion: this.customerRegion(draft.customer_id),
      approvers: this.snapshot.approvers,
      policy: this.policy,
      policyNowIso: this.policyNowIso,
      store: this.store,
      audit: this.audit
    });
  }

  listPendingApprovals(): ApprovalRequest[] {
    return this.store.listAll().filter(
      (request) =>
        request.status === "pending_specialist" ||
        request.status === "pending_regional" ||
        request.status === "pending_vp"
    );
  }

  getApprovalRequest(approvalId: string): ApprovalRequest | undefined {
    return this.store.getByRequestId(approvalId);
  }

  getAuditTrail(entityId: string): readonly AuditEvent[] {
    return this.audit.getByEntityId(entityId);
  }

  async approve(
    approvalId: string,
    actor: ActorContext
  ): Promise<ApprovalRequest | undefined> {
    const current = this.store.getByRequestId(approvalId);
    if (current === undefined) {
      return undefined;
    }

    if (current.status === "pending_specialist") {
      await recordSpecialistReview(this.store, this.audit, {
        draftId: current.draft.draft_id,
        actor_id: actor.actor_id,
        actor_role: actor.actor_role as "quote_specialist",
        timestamp: this.policyNowIso
      });
      const updated = this.store.getByRequestId(approvalId);
      if (
        updated !== undefined &&
        updated.required_tier === "specialist_only" &&
        updated.pre_routing_flags.length === 0
      ) {
        return recordApprovalGrant(this.store, this.audit, {
          draftId: updated.draft.draft_id,
          actor_id: actor.actor_id,
          actor_role: actor.actor_role,
          timestamp: this.policyNowIso
        });
      }
      return this.store.getByRequestId(approvalId);
    }

    if (current.status === "pending_regional" || current.status === "pending_vp") {
      return recordApprovalGrant(this.store, this.audit, {
        draftId: current.draft.draft_id,
        actor_id: actor.actor_id,
        actor_role: actor.actor_role,
        timestamp: this.policyNowIso
      });
    }

    return current;
  }

  async reject(
    approvalId: string,
    actor: ActorContext,
    reason?: string
  ): Promise<ApprovalRequest | undefined> {
    const current = this.store.getByRequestId(approvalId);
    if (current === undefined) {
      return undefined;
    }
    return recordApprovalRejection(this.store, this.audit, {
      draftId: current.draft.draft_id,
      actor_id: actor.actor_id,
      actor_role: actor.actor_role,
      timestamp: this.policyNowIso,
      reason
    });
  }

  get approvers(): readonly Approver[] {
    return this.snapshot.approvers;
  }
}