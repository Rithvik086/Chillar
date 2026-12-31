import {
  EqualSplitParticipant,
  ExactSplitAllocation,
  ExpenseSplit,
  PercentageSplitAllocation,
  ShareSplitAllocation,
} from "../expenses/types";
import { Paise } from "../money/money";
import { splitEqually } from "./equal";
import { splitByExactAmounts } from "./exact";
import { percentageToBasisPoints, splitByPercentage } from "./percentage";
import { splitByShares } from "./shares";

/** How an expense is divided, as the user entered it. */
export type SplitInput =
  | { type: "equal"; participants: readonly EqualSplitParticipant[] }
  | { type: "exact"; participants: readonly ExactSplitAllocation[] }
  | { type: "percentage"; participants: readonly PercentageSplitAllocation[] }
  | { type: "shares"; participants: readonly ShareSplitAllocation[] };

export interface CalculatedSplit extends ExpenseSplit {
  /** Basis points or number of shares; null for the types that have no such input. */
  inputValue: number | null;
}

/** Turns any kind of split into the exact amount each participant owes. */
export function calculateSplit(
  totalAmount: Paise,
  split: SplitInput,
): CalculatedSplit[] {
  switch (split.type) {
    case "equal":
      return withInputs(
        splitEqually(
          totalAmount,
          split.participants.map(({ userId }) => userId),
        ),
        () => null,
      );
    case "exact":
      return withInputs(
        splitByExactAmounts(totalAmount, split.participants),
        () => null,
      );
    case "percentage":
      return withInputs(
        splitByPercentage(totalAmount, split.participants),
        (index) =>
          percentageToBasisPoints(
            split.participants[index].percentage,
            split.participants[index].userId,
          ),
      );
    case "shares":
      return withInputs(
        splitByShares(totalAmount, split.participants),
        (index) => split.participants[index].shares,
      );
  }
}

function withInputs(
  splits: readonly ExpenseSplit[],
  inputAt: (index: number) => number | null,
): CalculatedSplit[] {
  return splits.map((entry, index) => ({
    ...entry,
    inputValue: inputAt(index),
  }));
}
