import type {
  ApprovalPolicyConfig,
  Approver,
  CustomerRegion,
  DraftQuote,
  DraftSubmissionResult,
  PricingCatalog,
  StockLookupState
} from "@ridgeline/domain";

import { enrichDraftQuote, type DraftEnrichment } from "../enrichment/enrich-draft-quote.js";
import { createApprovalRequestForDraft } from "../submission/create-approval-request.js";
import type { ApprovalRequestStore } from "../submission/approval-request-store.js";
import {
  auditDraftIngested,
  auditEnrichmentCompleted,
  auditSubmissionOutcome
} from "./quote-lifecycle-audit.js";
import type { AuditAppender } from "./quote-lifecycle-audit.js";

export type ProcessDraftWithAuditInput = {
  readonly draft: DraftQuote;
  readonly catalog: PricingCatalog;
  readonly stockByPart: ReadonlyMap<string, StockLookupState>;
  readonly reportingExportedAt: string;
  readonly customerRegion: CustomerRegion;
  readonly approvers: readonly Approver[];
  readonly policy: ApprovalPolicyConfig;
  readonly policyNowIso: string;
  readonly store: ApprovalRequestStore;
  readonly audit: AuditAppender;
};

export type ProcessDraftWithAuditResult = {
  readonly enrichment: DraftEnrichment;
  readonly submission: DraftSubmissionResult;
};

export async function processDraftWithAudit(
  input: ProcessDraftWithAuditInput
): Promise<ProcessDraftWithAuditResult> {
  const { draft, audit, policyNowIso } = input;

  const firstReceipt = !input.store.hasReceivedDraft(draft.draft_id);

  if (firstReceipt) {
    await auditDraftIngested(audit, draft, policyNowIso);
  }

  const enrichment = enrichDraftQuote({
    draft,
    catalog: input.catalog,
    stockByPart: input.stockByPart,
    reportingExportedAt: input.reportingExportedAt,
    policyNowIso,
    policy: input.policy
  });

  if (firstReceipt) {
    await auditEnrichmentCompleted(audit, draft.draft_id, enrichment, policyNowIso);
  }

  const submission = createApprovalRequestForDraft({
    draft,
    pricing: enrichment.pricing,
    pre_routing_flags: enrichment.pre_routing_flags,
    customerRegion: input.customerRegion,
    approvers: input.approvers,
    policy: input.policy,
    policyNowIso,
    store: input.store
  });

  if (firstReceipt && submission.outcome !== "idempotent_replay") {
    await auditSubmissionOutcome(audit, submission, policyNowIso);
  }

  return { enrichment, submission };
}