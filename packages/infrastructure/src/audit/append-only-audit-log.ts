import type { AuditEvent } from "@ridgeline/domain";
import type { AuditLogReader, AuditLogWriter } from "@ridgeline/domain";

function deepFreeze<T extends object>(value: T): T {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  Object.freeze(value);
  for (const key of Object.keys(value)) {
    const nested = (value as Record<string, unknown>)[key];
    if (typeof nested === "object" && nested !== null && !Object.isFrozen(nested)) {
      deepFreeze(nested);
    }
  }
  return value;
}

export class AppendOnlyAuditLog implements AuditLogWriter, AuditLogReader {
  private readonly events: AuditEvent[] = [];
  private readonly eventIds = new Set<string>();
  private sequence = 0;

  nextEventId(): string {
    this.sequence += 1;
    return `AUD-${String(this.sequence).padStart(6, "0")}`;
  }

  async append(event: AuditEvent): Promise<void> {
    if (this.eventIds.has(event.id)) {
      throw new Error(`audit event id already exists: ${event.id}`);
    }
    const frozen = deepFreeze(structuredClone(event));
    this.events.push(frozen);
    this.eventIds.add(event.id);
  }

  getAll(): readonly AuditEvent[] {
    return [...this.events];
  }

  getByEntityId(entityId: string): readonly AuditEvent[] {
    return this.events.filter((event) => event.entity_id === entityId);
  }
}