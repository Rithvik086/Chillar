import { useCallback, useRef, useState } from "react";
import { createGroup } from "@/services/groups/group.mutations";
import type { GroupDetailsInput } from "@/services/groups/group.types";
import { newRequestId } from "@/services/request-id";

export function useCreateGroup(): {
  submit: (input: GroupDetailsInput) => Promise<{ groupId: string } | null>;
  isSubmitting: boolean;
  error: string | null;
} {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  // One ID for as long as the form is open, so a retry cannot create a second group.
  const [clientRequestId] = useState(newRequestId);

  const submit = useCallback(async (input: GroupDetailsInput) => {
    if (submittingRef.current) return null;
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      return await createGroup({ ...input, clientRequestId });
    } catch (submitError) {
      // Stays locked after a success, so a second tap cannot create another group.
      submittingRef.current = false;
      setError(submitError instanceof Error ? submitError.message : "Unable to create the group.");
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }, [clientRequestId]);

  return { submit, isSubmitting, error };
}
