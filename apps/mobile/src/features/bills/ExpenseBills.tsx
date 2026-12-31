import { useRef, useState, type ReactElement } from "react";
import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  fetchBills,
  MAX_BILLS,
  removeBill,
  uploadBills,
  type Bill,
} from "@/services/bills/bill.service";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Section } from "@/shared/ui/Section";
import { ErrorState, Notice } from "@/shared/ui/States";
import { AddPhotoButtons, BILLS_HINT } from "./BillPicker";

/** The bill photos of a saved expense: open one, and for those who can edit the expense, add and remove. */
export function ExpenseBills({
  groupId,
  expenseId,
  canChange,
}: {
  groupId: string;
  expenseId: string;
  canChange: boolean;
}): ReactElement {
  const bills = useFocusedResource(
    expenseId,
    () => fetchBills(groupId, expenseId),
    "Unable to load the bill photos.",
  );
  const [open, setOpen] = useState<Bill | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [busy, setBusy] = useState<"add" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isLocked = useRef(false);

  async function run(
    name: "add" | "remove",
    operation: () => Promise<void>,
  ): Promise<void> {
    if (isLocked.current) return;
    isLocked.current = true;
    setBusy(name);
    setError(null);
    try {
      await operation();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      isLocked.current = false;
      setBusy(null);
      close();
      bills.refresh(); // Also after a failure: some of the photos may have been saved.
    }
  }

  function close(): void {
    setOpen(null);
    setIsRemoving(false);
  }

  return (
    <Section title="Bill photos">
      {bills.isLoading ? (
        <AppText tone="muted">Loading photos...</AppText>
      ) : null}
      {bills.error ? (
        <ErrorState message={bills.error} onRetry={bills.refresh} />
      ) : null}
      {bills.data?.length === 0 ? (
        <AppText tone="muted">No bill photos.</AppText>
      ) : null}
      {bills.data && bills.data.length > 0 ? (
        <View style={styles.photos}>
          {bills.data.map((bill, index) => (
            <Pressable
              key={bill.path}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Open bill photo ${index + 1}`}
              onPress={() => setOpen(bill)}
            >
              <Image source={{ uri: bill.url }} style={styles.photo} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {canChange && bills.data ? (
        <>
          <AddPhotoButtons
            room={MAX_BILLS - bills.data.length}
            disabled={busy !== null}
            onPicked={(uris) =>
              void run("add", () => uploadBills(groupId, expenseId, uris))
            }
          />
          <AppText variant="caption" tone="muted">
            {busy === "add" ? "Uploading..." : BILLS_HINT}
          </AppText>
        </>
      ) : null}
      {error ? <Notice tone="problem">{error}</Notice> : null}

      <Modal
        visible={open !== null}
        animationType="fade"
        onRequestClose={close}
      >
        <SafeAreaView style={styles.viewer}>
          {open ? (
            <Image
              source={{ uri: open.url }}
              accessibilityLabel="Bill photo"
              resizeMode="contain"
              style={styles.full}
            />
          ) : null}
          {isRemoving ? (
            <AppText>
              Remove this photo for everyone? It can't be brought back.
            </AppText>
          ) : null}
          <View style={styles.actions}>
            {isRemoving && open ? (
              <>
                <Button
                  variant="secondary"
                  label="Go back"
                  disabled={busy !== null}
                  onPress={() => setIsRemoving(false)}
                  style={styles.action}
                />
                <Button
                  variant="danger"
                  label="Remove"
                  busy={busy === "remove"}
                  onPress={() =>
                    void run("remove", () => removeBill(open.path))
                  }
                  style={styles.action}
                />
              </>
            ) : (
              <>
                {canChange ? (
                  <Button
                    variant="danger"
                    label="Remove photo"
                    onPress={() => setIsRemoving(true)}
                    style={styles.action}
                  />
                ) : null}
                <Button label="Close" onPress={close} style={styles.action} />
              </>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </Section>
  );
}

const styles = StyleSheet.create({
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photo: {
    width: 92,
    height: 120,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  viewer: {
    flex: 1,
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.canvas,
  },
  full: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
