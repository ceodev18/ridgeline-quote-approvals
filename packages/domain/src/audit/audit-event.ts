export type AuditEntityType =
  | "draft"
  | "approval_request"
  | "quote_line"
  | "pricing";

export type AuditAction =
  | "draft_ingested"
  | "enrichment_completed"
  | "duplicate_rejected"
  | "approval_request_created"
  | "specialist_review_recorded"
  | "approval_granted"
  | "approval_rejected"
  | "status_changed"
  | "field_updated"
  | "decision_recorded";

export type JsonAuditValue =
  | string
  | number
  | boolean
  | null
  | JsonAuditValue[]
  | { readonly [key: string]: JsonAuditValue };

export type AuditEvent = {
  readonly id: string;
  readonly timestamp: string;
  readonly actor_id: string;
  readonly actor_role: string;
  readonly action: AuditAction;
  readonly entity_type: AuditEntityType;
  readonly entity_id: string;
  readonly before: JsonAuditValue | null;
  readonly after: JsonAuditValue | null;
  readonly metadata?: Readonly<Record<string, JsonAuditValue>>;
};

export type AuditLog = {
  readonly events: readonly AuditEvent[];
};