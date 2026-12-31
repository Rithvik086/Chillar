import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import { JoinGroupScreen } from "@/features/invites/JoinGroupScreen";
import { singleParam } from "@/shared/navigation/params";

/** Opened by invitation links: chillar://join/<token>. */
export default function JoinFromLinkScreen(): ReactElement {
  const token = singleParam(
    useLocalSearchParams<{ token?: string | string[] }>().token,
  );
  return <JoinGroupScreen key={token} token={token} />;
}
