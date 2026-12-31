import { useRef, useState } from "react";
import { newRequestId } from "@/services/request-id";

export interface Submission {
  /** Runs the operation unless one is already running or has succeeded. Null when it did not succeed. */
  submit: <T>(
    operation: (clientRequestId: string) => Promise<T>,
  ) => Promise<T | null>;
  isSubmitting: boolean;
  error: string | null;
}

/**
 * Saves a form once: one request ID while the form is open, so a retry cannot save it twice. Pass the
 * ID when the same thing may already have been sent before the form opened.
 */
export function useSubmit(
  fallbackError: string,
  requestId?: string,
): Submission {
  const [clientRequestId] = useState(() => requestId ?? newRequestId());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLocked = useRef(false);

  async function submit<T>(
    operation: (clientRequestId: string) => Promise<T>,
  ): Promise<T | null> {
    if (isLocked.current) return null;
    isLocked.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      return await operation(clientRequestId);
    } catch (problem) {
      isLocked.current = false; // Stays locked after a success.
      setError(problem instanceof Error ? problem.message : fallbackError);
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }

  return { submit, isSubmitting, error };
}
