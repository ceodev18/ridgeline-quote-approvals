import type { AuditEvent } from "../audit/audit-event.js";

export interface AuditLogReader {
  getAll(): readonly AuditEvent[];
  getByEntityId(entityId: string): readonly AuditEvent[];
}