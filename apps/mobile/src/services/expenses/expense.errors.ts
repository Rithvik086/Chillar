import { DomainError } from "@chillar/core";

export type ExpenseErrorKind =
  | "authentication"
  | "permission"
  | "not_found"
  | "already_voided"
  | "conflict"
  | "invalid_data"
  | "duplicate"
  | "network"
  | "unexpected";

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export class ExpenseServiceError extends Error {
  readonly kind: ExpenseErrorKind;
  readonly originalCode: string | undefined;
  readonly originalMessage: string | undefined;

  constructor(
    kind: ExpenseErrorKind,
    message: string,
    original?: SupabaseLikeError,
  ) {
    super(message);
    this.name = "ExpenseServiceError";
    this.kind = kind;
    this.originalCode = original?.code;
    this.originalMessage = original?.message;
  }
}

type Subject = "expense" | "payment";

export function mapExpenseError(error: unknown): ExpenseServiceError {
  return mapServiceError(error, "expense");
}

export function mapServiceError(error: unknown, subject: Subject): ExpenseServiceError {
  if (error instanceof ExpenseServiceError) return error;
  const source = isSupabaseLikeError(error) ? error : undefined;
  const code = source?.code;
  const message = source?.message ?? (error instanceof Error ? error.message : "");
  const text = `${code ?? ""} ${message}`.toLowerCase();

  // A failed request reaches us from supabase-js as a plain object with an empty code.
  if (!code && /network|fetch|offline|connection|timeout/.test(text)) {
    return new ExpenseServiceError("network", "The request could not be completed. Check your connection and try again.", source);
  }
  if (code === "28000" || code === "401" || text.includes("authentication required") || text.includes("jwt")) {
    return new ExpenseServiceError("authentication", "Your session has expired. Please sign in again.", source);
  }
  if (code === "42501" || code === "403" || text.includes("permission denied") || text.includes("only the expense")) {
    return new ExpenseServiceError("permission", `You do not have permission to change this ${subject}.`, source);
  }
  if (code === "P0002" && text.includes("already voided")) {
    return new ExpenseServiceError("already_voided", "This expense has already been voided.", source);
  }
  if (code === "P0002" || text.includes("not found")) {
    return new ExpenseServiceError("not_found", `The ${subject} could not be found.`, source);
  }
  if (code === "23505" || text.includes("duplicate")) {
    return new ExpenseServiceError("duplicate", "Each payer and participant must be unique.", source);
  }
  if (
    code === "22023" ||
    code === "23514" ||
    (!source && (error instanceof TypeError || error instanceof RangeError || error instanceof DomainError))
  ) {
    return new ExpenseServiceError("invalid_data", `The ${subject} details are invalid.`, source);
  }
  return new ExpenseServiceError("unexpected", `The ${subject} operation failed. Please try again.`, source);
}

function isSupabaseLikeError(error: unknown): error is SupabaseLikeError {
  if (typeof error !== "object" || error === null) return false;
  // supabase-js also throws Error subclasses that carry a database code.
  return "code" in error || (!(error instanceof Error) && "message" in error);
}
