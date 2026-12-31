import type { FieldErrors } from "@/services/errors";
import {
  GROUP_TYPES,
  type GroupDetailsInput,
} from "@/services/groups/group.types";

export type GroupValidationErrors = FieldErrors<
  "name" | "description" | "type"
>;

export function validateGroupInput(
  input: GroupDetailsInput,
): GroupValidationErrors {
  const errors: GroupValidationErrors = {};
  const name = input.name.trim();
  const description = input.description?.trim() ?? "";

  if (name.length === 0) errors.name = "Enter a group name.";
  else if (name.length > 60)
    errors.name = "Group names can be up to 60 characters.";
  if (description.length > 200)
    errors.description = "Descriptions can be up to 200 characters.";
  if (!GROUP_TYPES.includes(input.type)) errors.type = "Choose a group type.";
  return errors;
}
