import { DomainError } from "@chillar/core";

/** What the app can do about an error. Every service function throws ServiceError. */
export type ServiceErrorKind =
  | "authentication" // Sign in again.
  | "permission" // This user may never do this.
  | "not_found"
  | "conflict" // Not possible right now, or someone else got there first.
  | "invalid_data" // Correct the input. See `fields`.
  | "network" // Try again with the same request ID.
  | "unexpected";

/** Refusals that database functions report by name, in the DETAIL of the error. */
const REASONS = {
  not_member: ["permission", "You are not a member of this group."],
  not_admin: ["permission", "Only a group admin can do this."],
  not_expense_manager: [
    "permission",
    "Only the person who added this expense or a group admin can change it.",
  ],
  not_payment_party: [
    "permission",
    "Only the recipient can confirm or reject a payment, and only the sender can cancel it.",
  ],
  group_archived: [
    "conflict",
    "This group is archived, so it can't be changed.",
  ],
  group_full: ["conflict", "This group already has 20 members."],
  unsettled_balance: ["conflict", "Balances must be settled first."],
  pending_payments: [
    "conflict",
    "A payment is still waiting to be confirmed, rejected or cancelled.",
  ],
  last_admin: [
    "conflict",
    "A group needs at least one admin. Make someone else an admin first.",
  ],
  member_not_found: ["not_found", "This person is no longer in the group."],
  participant_not_member: [
    "invalid_data",
    "Everyone on an expense must be a current member of the group.",
  ],
  recipient_not_member: [
    "invalid_data",
    "Choose another current member of the group.",
  ],
  sender_not_member: [
    "invalid_data",
    "Choose another current member of the group.",
  ],
  former_member: [
    "conflict",
    "Someone on this expense has left the group, so the amounts they paid or owed can't change.",
  ],
  already_voided: ["conflict", "This expense has already been deleted."],
  edited_elsewhere: [
    "conflict",
    "This expense was changed after you opened it. Reload it and try again.",
  ],
  request_reused: [
    "conflict",
    "This was already saved with different details. Check before trying again.",
  ],
  payment_resolved: [
    "conflict",
    "This payment has already been confirmed, rejected or cancelled.",
  ],
  invite_invalid: ["not_found", "This invitation link isn't valid."],
  invite_used: [
    "conflict",
    "This link has already let in as many people as it allows. Ask for a new one.",
  ],
  invite_already_yours: [
    "conflict",
    "You have already joined with this link once. Ask for a new one.",
  ],
  invite_revoked: [
    "conflict",
    "This invitation was cancelled. Ask for a new one.",
  ],
  invite_expired: [
    "conflict",
    "This invitation has expired. Ask for a new one.",
  ],
  invite_removed_member: [
    "permission",
    "You were removed from this group. Ask an admin for a new invitation.",
  ],
} as const satisfies Record<string, readonly [ServiceErrorKind, string]>;

export type ServiceErrorReason = keyof typeof REASONS;
export type ServiceSubject =
  | "expense"
  | "payment"
  | "group"
  | "invitation"
  | "profile"
  | "activity"
  | "bill photo";

/** Messages by form field, for showing next to the input. */
export type FieldErrors<Field extends string = string> = Partial<
  Record<Field, string>
>;

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

export class ServiceError extends Error {
  readonly kind: ServiceErrorKind;
  readonly reason: ServiceErrorReason | undefined;
  readonly fields: FieldErrors;
  readonly originalCode: string | undefined;
  readonly originalMessage: string | undefined;

  constructor(
    kind: ServiceErrorKind,
    message: string,
    options: {
      reason?: ServiceErrorReason;
      fields?: FieldErrors;
      original?: SupabaseLikeError;
    } = {},
  ) {
    super(message);
    this.name = "ServiceError";
    this.kind = kind;
    this.reason = options.reason;
    this.fields = options.fields ?? {};
    this.originalCode = options.original?.code;
    this.originalMessage = options.original?.message;
  }
}

export function invalidFields(fields: FieldErrors): ServiceError {
  return new ServiceError("invalid_data", Object.values(fields).join(" "), {
    fields,
  });
}

/** Runs a service operation so that whatever goes wrong reaches the caller as a ServiceError. */
export async function serviceCall<T>(
  subject: ServiceSubject,
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw mapServiceError(error, subject);
  }
}

export function mapServiceError(
  error: unknown,
  subject: ServiceSubject,
): ServiceError {
  if (error instanceof ServiceError) return error;
  const original = isSupabaseLikeError(error) ? error : undefined;
  const code = original?.code;
  const message =
    original?.message ?? (error instanceof Error ? error.message : "");
  const text = `${code ?? ""} ${message}`.toLowerCase();

  const reason = original?.details;
  if (isReason(reason))
    return new ServiceError(REASONS[reason][0], REASONS[reason][1], {
      reason,
      original,
    });

  // A failed request reaches us from supabase-js as a plain object with an empty code.
  if (!code && /network|fetch|offline|connection|timeout/.test(text)) {
    return new ServiceError(
      "network",
      "The request could not be completed. Check your connection and try again.",
      { original },
    );
  }
  if (
    code === "28000" ||
    code === "401" ||
    text.includes("authentication required") ||
    text.includes("jwt")
  ) {
    return new ServiceError(
      "authentication",
      "Your session has expired. Please sign in again.",
      { original },
    );
  }
  if (code === "42501" || code === "403") {
    return new ServiceError(
      "permission",
      `You do not have permission to access or change this ${subject}.`,
      { original },
    );
  }
  if (code === "P0002") {
    return new ServiceError("not_found", `The ${subject} could not be found.`, {
      original,
    });
  }
  // The only reference a user's request can break is the one to their own profile.
  if (code === "23503") {
    return new ServiceError(
      "conflict",
      "Your profile is not ready yet. Please sign out and sign in again.",
      { original },
    );
  }
  if (
    code === "22023" ||
    code === "23514" ||
    code === "23505" ||
    (!original &&
      (error instanceof TypeError ||
        error instanceof RangeError ||
        error instanceof DomainError))
  ) {
    return new ServiceError(
      "invalid_data",
      `The ${subject} details are invalid.`,
      { original },
    );
  }
  return new ServiceError(
    "unexpected",
    `Something went wrong with this ${subject}. Please try again.`,
    { original },
  );
}

function isReason(value: unknown): value is ServiceErrorReason {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(REASONS, value)
  );
}

function isSupabaseLikeError(error: unknown): error is SupabaseLikeError {
  if (typeof error !== "object" || error === null) return false;
  // supabase-js also throws Error subclasses that carry a database code.
  return "code" in error || (!(error instanceof Error) && "message" in error);
}
