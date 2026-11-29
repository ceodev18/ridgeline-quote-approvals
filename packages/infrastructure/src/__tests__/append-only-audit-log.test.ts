import { buildAuditEvent, SYSTEM_ACTOR_ID, SYSTEM_ACTOR_ROLE } from "@ridgeline/domain";

import { AppendOnlyAuditLog } from "../audit/append-only-audit-log.js";

describe("AppendOnlyAuditLog", () => {
  it("appends events and rejects duplicate ids", async () => {
    const log = new AppendOnlyAuditLog();
    const event = buildAuditEvent({
      id: log.nextEventId(),
      timestamp: "2026-10-12T09:30:00-05:00",
      actor_id: SYSTEM_ACTOR_ID,
      actor_role: SYSTEM_ACTOR_ROLE,
      action: "draft_ingested",
      entity_type: "draft",
      entity_id: "DQ-1",
      after: { rfq_id: "RFQ-1" }
    });
    await log.append(event);
    await expect(log.append(event)).rejects.toThrow(/already exists/);
    expect(log.getAll()).toHaveLength(1);
  });

  it("freezes stored events (no in-place updates)", async () => {
    const log = new AppendOnlyAuditLog();
    const event = buildAuditEvent({
      id: log.nextEventId(),
      timestamp: "2026-10-12T09:30:00-05:00",
      actor_id: "S01",
      actor_role: "quote_specialist",
      action: "enrichment_completed",
      entity_type: "draft",
      entity_id: "DQ-1",
      after: { net_total: 100 }
    });
    await log.append(event);
    const stored = log.getAll()[0]!;
    expect(Object.isFrozen(stored)).toBe(true);
    expect(() => {
      (stored as { actor_id: string }).actor_id = "hacker";
    }).toThrow();
    expect(stored.actor_id).toBe("S01");
  });

  it("exposes no update or delete API", () => {
    const log = new AppendOnlyAuditLog();
    expect("update" in (log as object)).toBe(false);
    expect("delete" in (log as object)).toBe(false);
    expect("remove" in (log as object)).toBe(false);
  });
});