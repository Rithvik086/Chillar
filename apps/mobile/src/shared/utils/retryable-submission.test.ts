import { expect, it, vi } from "vitest";
import { ServiceError } from "@/services/errors";
import { mayHaveBeenSaved, retryableSubmission } from "./retryable-submission";

const lost = new ServiceError("network", "Offline");

it("saves the new details directly when the first attempt turns out never to have been saved", async () => {
  const create = vi.fn()
    .mockRejectedValueOnce(lost)
    .mockRejectedValueOnce(new ServiceError("invalid_data", "Someone left")) // The first details, repeated.
    .mockResolvedValueOnce("saved");
  const amend = vi.fn();
  const submit = retryableSubmission<string, string>({ create, amend });
  await expect(submit("first")).rejects.toBe(lost);
  await expect(submit("second")).resolves.toBe("saved");
  expect(create.mock.calls).toEqual([["first"], ["first"], ["second"]]);
  expect(amend).not.toHaveBeenCalled();
});

it("still remembers the first attempt when repeating it is refused for another reason", async () => {
  const expired = new ServiceError("authentication", "Sign in");
  const create = vi.fn().mockRejectedValueOnce(lost).mockRejectedValueOnce(expired).mockResolvedValueOnce("record");
  const amend = vi.fn().mockResolvedValue("amended");
  const submit = retryableSubmission<string, string>({ create, amend });
  await expect(submit("first")).rejects.toBe(lost);
  await expect(submit("second")).rejects.toBe(expired);
  await expect(submit("second")).resolves.toBe("amended");
  expect(amend).toHaveBeenCalledWith("record", "second");
});

it("treats only answers from the database as certain", () => {
  expect(mayHaveBeenSaved(lost)).toBe(true);
  expect(mayHaveBeenSaved(new ServiceError("unexpected", "Bad gateway"))).toBe(true);
  expect(mayHaveBeenSaved(new ServiceError("unexpected", "Broken", { original: { code: "XX000" } }))).toBe(false);
  expect(mayHaveBeenSaved(new ServiceError("conflict", "Archived"))).toBe(false);
});
