import { ServiceError, type ServiceErrorKind } from "@/services/errors";

export interface LoadError {
  message: string;
  kind: ServiceErrorKind;
}

export interface ResourceState<T> {
  key: string | undefined;
  data: T | null;
  error: LoadError | null;
}

/** After these the user may no longer see the data, so it must not stay on the screen. */
const HIDES_DATA: readonly ServiceErrorKind[] = ["authentication", "permission", "not_found"];

export function toLoadError(failure: unknown, fallbackMessage: string): LoadError {
  return {
    message: failure instanceof Error ? failure.message : fallbackMessage,
    kind: failure instanceof ServiceError ? failure.kind : "unexpected",
  };
}

/** A failed reload keeps what was already loaded, for example when the connection drops. */
export function stateAfterFailure<T>(
  previous: ResourceState<T>,
  key: string | undefined,
  failure: unknown,
  fallbackMessage: string,
): ResourceState<T> {
  const error = toLoadError(failure, fallbackMessage);
  const keepsData = previous.key === key && !HIDES_DATA.includes(error.kind);
  return { key, data: keepsData ? previous.data : null, error };
}
