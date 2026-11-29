import type { ApprovalRequest, DraftQuote } from "@ridgeline/domain";

/** In-memory registry until persistent storage exists. */
export class ApprovalRequestStore {
  private readonly byDraftId = new Map<string, ApprovalRequest>();
  private readonly receivedDrafts: DraftQuote[] = [];

  getByDraftId(draftId: string): ApprovalRequest | undefined {
    return this.byDraftId.get(draftId);
  }

  getByRequestId(requestId: string): ApprovalRequest | undefined {
    for (const request of this.byDraftId.values()) {
      if (request.id === requestId) {
        return request;
      }
    }
    return undefined;
  }

  listAll(): ApprovalRequest[] {
    return [...this.byDraftId.values()];
  }

  hasDraftId(draftId: string): boolean {
    return this.byDraftId.has(draftId);
  }

  hasReceivedDraft(draftId: string): boolean {
    return this.receivedDrafts.some((draft) => draft.draft_id === draftId);
  }

  getReceivedDrafts(): readonly DraftQuote[] {
    return this.receivedDrafts;
  }

  save(approvalRequest: ApprovalRequest, draft: DraftQuote): void {
    this.byDraftId.set(draft.draft_id, approvalRequest);
    if (!this.receivedDrafts.some((d) => d.draft_id === draft.draft_id)) {
      this.receivedDrafts.push(draft);
    }
  }

  replace(approvalRequest: ApprovalRequest): void {
    this.byDraftId.set(approvalRequest.draft.draft_id, approvalRequest);
  }

  recordReceivedDuplicate(draft: DraftQuote): void {
    if (!this.receivedDrafts.some((d) => d.draft_id === draft.draft_id)) {
      this.receivedDrafts.push(draft);
    }
  }
}