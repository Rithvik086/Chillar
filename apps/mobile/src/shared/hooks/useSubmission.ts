import { useCallback, useRef, useState } from "react";
import { mayHaveBeenSaved } from "@/shared/utils/retryable-submission";
import { toLoadError, type LoadError } from "./resource-state";

export interface Submission<Input, Saved> {
  /** Resolves to null when it failed, with the reason in `error`. */
  submit: (input: Input) => Promise<Saved | null>;
  isSubmitting: boolean;
  error: LoadError | null;
  /** The last attempt may have been saved, although no answer arrived. */
  isUnconfirmed: boolean;
}

/**
 * Submits a form at most once at a time. `makeSubmit` runs once, when the form opens, so that a
 * request ID made inside it stays the same for every retry.
 */
export function useSubmission<Input, Saved>(
  makeSubmit: () => (input: Input) => Promise<Saved>,
  fallbackError: string,
): Submission<Input, Saved> {
  const [run] = useState(makeSubmit);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failure, setFailure] = useState<{ error: LoadError; isUnconfirmed: boolean } | null>(null);
  const isLocked = useRef(false);

  const submit = useCallback(async (input: Input) => {
    if (isLocked.current) return null;
    isLocked.current = true;
    setIsSubmitting(true);
    try {
      const saved = await run(input);
      setFailure(null);
      return saved;
    } catch (error) {
      // Stays locked after a success, so a second tap cannot save again.
      isLocked.current = false;
      setFailure({ error: toLoadError(error, fallbackError), isUnconfirmed: mayHaveBeenSaved(error) });
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }, [run, fallbackError]);

  return { submit, isSubmitting, error: failure?.error ?? null, isUnconfirmed: failure?.isUnconfirmed ?? false };
}
