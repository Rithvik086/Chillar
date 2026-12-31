import { describe, expect, it } from "vitest";
import type {
  ActivityEvent,
  ActivityType,
} from "@/services/activity/activity.service";
import { describeActivity } from "./describeActivity";

const me = { id: "me", name: "Asha", avatarUrl: null };
const kabir = { id: "kabir", name: "Kabir", avatarUrl: null };
const title = (type: ActivityType, changes: Partial<ActivityEvent> = {}) =>
  describeActivity(
    {
      id: 1,
      type,
      groupId: "g",
      groupName: "Goa",
      entityId: null,
      actor: me,
      subject: null,
      createdAt: "2026-12-25T00:00:00Z",
      amountPaise: null,
      description: null,
      role: null,
      automatic: false,
      ...changes,
    },
    me.id,
  ).title;

describe("activity sentences", () => {
  it("speaks to the signed-in user", () => {
    expect(title("expense_created", { description: "Dinner" })).toBe(
      "You added “Dinner”",
    );
    expect(title("payment_recorded", { actor: kabir, subject: me })).toBe(
      "Kabir recorded a payment to you",
    );
    expect(title("payment_confirmed", { subject: kabir })).toBe(
      "You confirmed a payment from Kabir",
    );
    expect(title("member_joined", { actor: kabir, subject: me })).toBe(
      "You joined the group",
    );
  });
  it("explains automatic role changes without blaming anyone", () => {
    expect(
      title("member_role_changed", {
        actor: kabir,
        subject: me,
        role: "admin",
        automatic: true,
      }),
    ).toBe("You became an admin");
    expect(
      title("member_role_changed", { subject: kabir, role: "member" }),
    ).toBe("You made Kabir a member");
  });
  it("copes with deleted accounts and types added later", () => {
    expect(title("group_created", { actor: null })).toBe(
      "Someone created the group",
    );
    expect(title("something_new" as ActivityType, { actor: kabir })).toBe(
      "Kabir updated the group",
    );
  });
});
