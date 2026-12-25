import { randomUUID } from "expo-crypto";

/**
 * Identifies one attempt to create something. Make it once when a form opens and send the same
 * value on every retry: the database then creates the record at most once.
 */
export function newRequestId(): string {
  return randomUUID();
}
