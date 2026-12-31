import type { ReactElement } from "react";
import { Image } from "react-native";
import type { GroupType } from "@/services/groups/group.types";

const labels: Record<GroupType, number> = {
  trip: require("../../../assets/art/group-trip.webp"),
  home: require("../../../assets/art/group-home.webp"),
  couple: require("../../../assets/art/group-couple.webp"),
  friends: require("../../../assets/art/group-friends.webp"),
  family: require("../../../assets/art/group-family.webp"),
  other: require("../../../assets/art/group-other.webp"),
};

/** The small matchbox label for a type of group. Decorative: the name is always next to it. */
export function GroupLabel({
  type,
  size = 48,
}: {
  type: GroupType;
  size?: number;
}): ReactElement {
  return (
    <Image
      source={labels[type] ?? labels.other}
      accessible={false}
      aria-hidden
      style={{ width: size, height: size, borderRadius: size / 14 }}
    />
  );
}
