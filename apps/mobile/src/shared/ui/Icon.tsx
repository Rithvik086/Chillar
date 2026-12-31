import { Image } from "react-native";
import type { ReactElement } from "react";
import { colors } from "@/shared/theme";

const sources = {
  home: require("../../../assets/icons/home.webp"),
  groups: require("../../../assets/icons/groups.webp"),
  activity: require("../../../assets/icons/activity.webp"),
  profile: require("../../../assets/icons/profile.webp"),
  back: require("../../../assets/icons/back.webp"),
  plus: require("../../../assets/icons/plus.webp"),
  close: require("../../../assets/icons/close.webp"),
  check: require("../../../assets/icons/check.webp"),
  invite: require("../../../assets/icons/invite.webp"),
  payment: require("../../../assets/icons/payment.webp"),
  void: require("../../../assets/icons/void.webp"),
};

export type IconName = keyof typeof sources;

/** Decorative: the text or button around it carries the meaning. */
export function Icon({
  name,
  size = 24,
  color = colors.ink,
}: {
  name: IconName;
  size?: number;
  color?: string;
}): ReactElement {
  return (
    <Image
      source={sources[name]}
      tintColor={color}
      style={{ width: size, height: size }}
      accessible={false}
      aria-hidden
    />
  );
}
