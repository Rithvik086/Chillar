import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type {
  GroupDetail,
  PersonalDebt,
} from "@/features/groups/types/group-detail.types";
import {
  personName,
  sentence,
  sortDebts,
} from "@/features/groups/utils/group-detail";
import type { PaymentDirection } from "@/features/payments/settle-up";
import type { PendingPayment } from "@/services/settlements/payment.repository";
import { balanceLabel, balanceTone, formatRupees } from "@/shared/format";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Avatar } from "@/shared/ui/Avatar";
import { Button } from "@/shared/ui/Button";
import { Ledger } from "@/shared/ui/Ledger";
import { Section, TextButton } from "@/shared/ui/Section";

/** Who owes whom: the user first, then everyone else. */
export function BalancesTab({
  detail,
  userId,
  waiting,
  onSettle,
  onAddUpiId,
}: {
  detail: GroupDetail;
  userId: string;
  /** Payments the user recorded that are not confirmed yet. */
  waiting: readonly PendingPayment[];
  /** Left out when the group can't be changed. */
  onSettle?: (direction: PaymentDirection, personId: string) => void;
  /** Left out unless the user has no UPI ID yet. */
  onAddUpiId?: () => void;
}): ReactElement {
  const { debts, members, people, totalExpensesPaise } = detail;
  const { youOwe, owedToYou, betweenOthers } = sortDebts(debts, userId);
  const nameOf = (id: string): string => personName(people, id, userId);
  const waitingFor = (id: string): number =>
    waiting
      .filter((payment) => payment.to_user_id === id)
      .reduce((sum, payment) => sum + payment.amount_paise, 0);

  const cards = (list: PersonalDebt[], direction: PaymentDirection) => (
    <View style={styles.book}>
      {list.map(({ userId: id, amount }, index) => {
        const name = nameOf(id);
        const unconfirmed = direction === "paid" ? waitingFor(id) : 0;
        return (
          <View key={id} style={[styles.row, index > 0 && styles.ruled]}>
            <Avatar name={name} imageUrl={people.get(id)?.avatarUrl} />
            <View accessible style={styles.text}>
              <AppText variant="strong" numberOfLines={3}>
                {name}
              </AppText>
              <AppText
                variant="amount"
                tone={direction === "paid" ? "negative" : "positive"}
              >
                {formatRupees(amount)}
              </AppText>
              {unconfirmed > 0 ? (
                <AppText variant="caption" tone="muted">
                  {`${formatRupees(unconfirmed)} waiting for them to confirm`}
                </AppText>
              ) : null}
            </View>
            {onSettle ? (
              <Button
                variant="secondary"
                label={direction === "paid" ? "Settle up" : "Got paid"}
                accessibilityLabel={
                  direction === "paid"
                    ? `Settle up with ${name}`
                    : `Record a payment from ${name}`
                }
                onPress={() => onSettle(direction, id)}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );

  return (
    <>
      {youOwe.length > 0 ? (
        <Section title="You owe">{cards(youOwe, "paid")}</Section>
      ) : null}
      {owedToYou.length > 0 ? (
        <Section title="You're owed">
          {cards(owedToYou, "received")}
          {onAddUpiId ? (
            <TextButton
              label="Add your UPI ID so they can pay you from Chillar"
              onPress={onAddUpiId}
            />
          ) : null}
        </Section>
      ) : null}
      {betweenOthers.length > 0 ? (
        <Section title="Between others">
          <Ledger
            entries={betweenOthers.map(({ fromUserId, toUserId, amount }) => ({
              key: `${fromUserId}-${toUserId}`,
              leading: (
                <Avatar
                  name={nameOf(fromUserId)}
                  imageUrl={people.get(fromUserId)?.avatarUrl}
                />
              ),
              title: sentence(`${nameOf(fromUserId)} owes ${nameOf(toUserId)}`),
              amount: formatRupees(amount),
            }))}
          />
        </Section>
      ) : null}
      {debts.length === 0 ? (
        <AppText tone="muted">Everyone in this group is settled up.</AppText>
      ) : members.length > 2 ? (
        <AppText variant="caption" tone="muted">
          Chillar combines what everyone owes into as few payments as possible,
          so you may settle up with someone other than the person who paid.
        </AppText>
      ) : null}
      {/* With two people, the debt above already says it all. */}
      {members.length > 2 ? (
        <Section title="Everyone's balance">
          <Ledger
            entries={members.map((member) => ({
              key: member.id,
              leading: (
                <Avatar name={member.name} imageUrl={member.avatarUrl} />
              ),
              title: member.id === userId ? "You" : member.name,
              amount:
                member.balance === 0
                  ? undefined
                  : formatRupees(Math.abs(member.balance)),
              amountTone: balanceTone(member.balance),
              amountDetail:
                member.balance === 0 || member.id === userId
                  ? balanceLabel(member.balance)
                  : member.balance > 0
                    ? "Is owed"
                    : "Owes",
            }))}
          />
        </Section>
      ) : null}
      <View accessible style={styles.total}>
        <AppText tone="muted">Group spending so far</AppText>
        <AppText variant="amount">{formatRupees(totalExpensesPaise)}</AppText>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  book: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 72,
    padding: 12,
  },
  ruled: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, gap: 1 },
  total: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: space.sm,
  },
});
