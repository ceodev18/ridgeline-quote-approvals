import type { ApprovalRequest } from "./approval-request.js";

export type DraftSubmissionResult = {
  readonly draft_id: string;
  /** Set when this draft is a duplicate; points to the original draft_id. */
  readonly duplicate_of: string | null;
  /** Null when duplicate — no second approval request is created. */
  readonly approval_request: ApprovalRequest | null;
  readonly outcome: "created" | "duplicate_rejected" | "idempotent_replay";
};