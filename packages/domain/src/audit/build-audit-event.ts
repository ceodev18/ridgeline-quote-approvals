import type { AuditAction, AuditEntityType, AuditEvent, JsonAuditValue } from "./audit-event.js";

export type BuildAuditEventInput = {
  readonly id: string;
  readonly timestamp: string;
  readonly actor_id: string;
  readonly actor_role: string;
  readonly action: AuditAction;
  readonly entity_type: AuditEntityType;
  readonly entity_id: string;
  readonly before?: JsonAuditValue | null;
  readonly after?: JsonAuditValue | null;
  readonly metadata?: Readonly<Record<string, JsonAuditValue>>;
};

export function buildAuditEvent(input: BuildAuditEventInput): AuditEvent {
  return {
    id: input.id,
    timestamp: input.timestamp,
    actor_id: input.actor_id,
    actor_role: input.actor_role,
    action: input.action,
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    before: input.before ?? null,
    after: input.after ?? null,
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {})
  };
}

export const SYSTEM_ACTOR_ID = "SYSTEM";
export const SYSTEM_ACTOR_ROLE = "system";