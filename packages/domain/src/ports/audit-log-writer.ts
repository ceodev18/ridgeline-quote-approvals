import type { AuditEvent } from "../audit/audit-event.js";

export interface AuditLogWriter {
  append(event: AuditEvent): Promise<void>;
}