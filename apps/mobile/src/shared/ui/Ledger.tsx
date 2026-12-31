import type { ReactElement, ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { colors, radius } from "@/shared/theme";
import { AppText, type TextTone } from "./AppText";
import { Icon, type IconName } from "./Icon";

export interface LedgerEntry {
  key: string;
  leading?: ReactNode;
  title: string;
  /** Small text under the title. */
  detail?: string;
  /** Already formatted. */
  amount?: string;
  amountTone?: TextTone;
  /** Says in words what the amount means, so colour is never the only sign. */
  amountDetail?: string;
  faded?: boolean;
  onPress?: () => void;
}

/**
 * Rows of a printed account book: entries on the left, and figures in their own column behind the
 * red margin rule. The column is as wide as its longest figure, so every row lines up; when a small
 * screen has no room for that, long figures get smaller type and are never cut off.
 */
export function Ledger({
  entries,
}: {
  entries: readonly LedgerEntry[];
}): ReactElement {
  const { width, fontScale } = useWindowDimensions();
  const longest = Math.max(
    ...entries.map(({ amount = "", amountDetail = "" }) =>
      Math.max(amount.length * 9.2, amountDetail.length * 7),
    ),
  );
  const column = Math.min(Math.max(76, longest) * fontScale + 24, width * 0.36);
  return (
    <View style={styles.book}>
      {entries.map((entry, index) => (
        <Row
          key={entry.key}
          entry={entry}
          column={column}
          fontScale={fontScale}
          isFirst={index === 0}
        />
      ))}
    </View>
  );
}

function Row({
  entry,
  column,
  fontScale,
  isFirst,
}: {
  entry: LedgerEntry;
  column: number;
  fontScale: number;
  isFirst: boolean;
}): ReactElement {
  const content = (
    <>
      <View style={[styles.entry, entry.faded && styles.faded]}>
        {entry.leading}
        <View style={styles.text}>
          <AppText variant="strong" numberOfLines={4}>
            {entry.title}
          </AppText>
          {entry.detail ? (
            <AppText variant="caption" tone="muted">
              {entry.detail}
            </AppText>
          ) : null}
        </View>
      </View>
      {entry.amount || entry.amountDetail ? (
        <View
          style={[
            styles.figures,
            { width: column },
            entry.faded && styles.faded,
          ]}
        >
          {entry.amount ? (
            <AppText
              variant="amount"
              tone={entry.amountTone}
              style={{
                fontSize: Math.min(
                  15,
                  (column - 25) / fontScale / (entry.amount.length * 0.6),
                ),
              }}
            >
              {entry.amount}
            </AppText>
          ) : null}
          {entry.amountDetail ? (
            <AppText variant="caption" tone="muted" style={styles.amountDetail}>
              {entry.amountDetail}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </>
  );
  const row = [styles.row, !isFirst && styles.ruled];
  const label = [entry.title, entry.detail, entry.amountDetail, entry.amount]
    .filter(Boolean)
    .join(", ");
  return entry.onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={entry.onPress}
      style={({ pressed }) => [row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label} style={row}>
      {content}
    </View>
  );
}

/** Square icon at the start of an entry. */
export function LedgerIcon({ name }: { name: IconName }): ReactElement {
  return (
    <View style={styles.icon}>
      <Icon name={name} size={20} color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  book: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "stretch", minHeight: 64 },
  ruled: { borderTopWidth: 1, borderTopColor: colors.line },
  pressed: { backgroundColor: colors.tint },
  entry: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  text: { flex: 1, gap: 1 },
  figures: {
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderLeftWidth: 1,
    borderLeftColor: colors.margin,
  },
  amountDetail: { textAlign: "right" },
  faded: { opacity: 0.62 },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    backgroundColor: colors.tint,
  },
});
