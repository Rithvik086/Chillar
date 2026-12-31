import type { ActivityEvent } from "@/services/activity/activity.service";
import type { IconName } from "@/shared/ui/Icon";

export interface ActivityText {
  icon: IconName;
  title: string;
}

/** One sentence about an event, from the point of view of the signed-in user. */
export function describeActivity(
  event: ActivityEvent,
  userId: string | undefined,
): ActivityText {
  const actor =
    event.actor === null
      ? "Someone"
      : event.actor.id === userId
        ? "You"
        : event.actor.name;
  const other =
    event.subject === null
      ? "someone"
      : event.subject.id === userId
        ? "you"
        : event.subject.name;
  const expense = event.description ? `“${event.description}”` : "an expense";
  switch (event.type) {
    case "group_created":
      return { icon: "groups", title: `${actor} created the group` };
    case "group_archived":
      return { icon: "groups", title: `${actor} archived the group` };
    case "group_unarchived":
      return { icon: "groups", title: `${actor} reopened the group` };
    case "member_joined":
      return {
        icon: "invite",
        title: `${event.subject ? capitalise(other) : actor} joined the group`,
      };
    case "member_left":
      return { icon: "profile", title: `${actor} left the group` };
    case "member_removed":
      return { icon: "profile", title: `${actor} removed ${other}` };
    case "member_role_changed": {
      const role = event.role === "admin" ? "an admin" : "a member";
      return {
        icon: "profile",
        title: event.automatic
          ? `${capitalise(other)} became ${role}`
          : `${actor} made ${other} ${role}`,
      };
    }
    case "expense_created":
      return { icon: "activity", title: `${actor} added ${expense}` };
    case "expense_updated":
      return { icon: "activity", title: `${actor} changed ${expense}` };
    case "expense_voided":
      return { icon: "void", title: `${actor} deleted ${expense}` };
    case "payment_recorded":
      return {
        icon: "payment",
        title: `${actor} recorded a payment to ${other}`,
      };
    case "payment_confirmed":
      return {
        icon: "check",
        title: `${actor} confirmed a payment from ${other}`,
      };
    case "payment_rejected":
      return {
        icon: "close",
        title: `${actor} did not receive a payment from ${other}`,
      };
    case "payment_cancelled":
      return {
        icon: "close",
        title: `${actor} cancelled a payment to ${other}`,
      };
    // The server may add types before the app knows them.
    default:
      return { icon: "activity", title: `${actor} updated the group` };
  }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
