import { ServiceError } from "@/services/errors";

/** True when the request may have been saved although no answer arrived. */
export function mayHaveBeenSaved(error: unknown): boolean {
  if (!(error instanceof ServiceError)) return true;
  if (error.kind === "network") return true;
  // An error with a code is an answer from the database: it refused, and saved nothing.
  return (error.kind === "unexpected" || error.kind === "not_found") && !error.originalCode;
}

/**
 * Submits one form, however often the user has to retry. `create` must use the same request ID on
 * every call.
 *
 * The database refuses a request ID that comes back with other details. So when an answer was lost
 * and the user edits the form before retrying, the first attempt is repeated exactly, which creates
 * or finds the record, and `amend` then saves the new details to that record.
 */
export function retryableSubmission<Input, Saved>({
  create,
  amend,
}: {
  create: (input: Input) => Promise<Saved>;
  amend: (saved: Saved, input: Input) => Promise<Saved>;
}): (input: Input) => Promise<Saved> {
  let unconfirmed: { input: Input } | null = null;

  return async (input) => {
    if (unconfirmed) {
      let saved: { record: Saved } | null = null;
      try {
        saved = { record: await create(unconfirmed.input) };
      } catch (error) {
        // Existing records are found before the details are checked, so this one was never saved.
        const neverSaved = error instanceof ServiceError && error.kind === "invalid_data";
        if (!neverSaved) throw error;
      }
      if (saved) return amend(saved.record, input);
      unconfirmed = null;
    }
    try {
      return await create(input);
    } catch (error) {
      if (mayHaveBeenSaved(error)) unconfirmed = { input };
      throw error;
    }
  };
}
