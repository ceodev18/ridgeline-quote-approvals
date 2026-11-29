import type { ApprovalRequest, ApproverRole } from "@ridgeline/domain";

export type RequestActor = {
  readonly actor_id: string;
  readonly actor_role: ApproverRole | string;
};

const PENDING_ROLE: Record<string, ApproverRole | "quote_specialist"> = {
  pending_specialist: "quote_specialist",
  pending_regional: "regional_manager",
  pending_vp: "vp_sales"
};

function isAssignedApprover(request: ApprovalRequest, actorId: string): boolean {
  return request.required_approvers.some(
    (slot: ApprovalRequest["required_approvers"][number]) => slot.approver_id === actorId
  );
}

export function assertCanActOnApproval(
  request: ApprovalRequest,
  actor: RequestActor,
  action: "approve" | "reject"
): void {
  const requiredRole = PENDING_ROLE[request.status];
  if (requiredRole === undefined) {
    throw new ForbiddenError(`approval ${request.id} is not actionable (status ${request.status})`);
  }
  if (actor.actor_role !== requiredRole) {
    throw new ForbiddenError(
      `${action} requires role ${requiredRole}, got ${actor.actor_role}`
    );
  }
  if (!isAssignedApprover(request, actor.actor_id)) {
    throw new ForbiddenError(
      `actor ${actor.actor_id} is not assigned to approval ${request.id}`
    );
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message: string) {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export function parseActorHeaders(headers: Record<string, string | string[] | undefined>): RequestActor {
  const actorId = headerValue(headers["x-actor-id"]);
  const actorRole = headerValue(headers["x-actor-role"]);
  if (actorId === undefined || actorRole === undefined) {
    throw new UnauthorizedError("X-Actor-Id and X-Actor-Role headers are required");
  }
  return { actor_id: actorId, actor_role: actorRole };
}

function headerValue(value: string | string[] | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return Array.isArray(value) ? value[0] : value;
}