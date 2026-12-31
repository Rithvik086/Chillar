import { useRef, useState, type ReactElement } from "react";
import { Image, StyleSheet, View } from "react-native";
import { MAX_BILLS } from "@/services/bills/bill.service";
import { colors, radius } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { TextButton } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { pickBillPhotos } from "./pickBillPhotos";

export const BILLS_HINT = `Up to ${MAX_BILLS} photos. They're deleted once everyone in the group has settled up.`;

/** Chooses photos that are uploaded later, together with the expense. */
export function BillPicker({
  photos,
  disabled,
  onChange,
}: {
  photos: string[];
  disabled: boolean;
  onChange: (photos: string[]) => void;
}): ReactElement {
  return (
    <View style={styles.picker}>
      <AppText variant="caption" tone="muted">
        {BILLS_HINT}
      </AppText>
      {photos.length > 0 ? (
        <View style={styles.photos}>
          {photos.map((uri, index) => (
            <View key={uri}>
              <Image
                source={{ uri }}
                accessibilityLabel={`Bill photo ${index + 1}`}
                style={styles.photo}
              />
              {disabled ? null : (
                <TextButton
                  label="Remove"
                  onPress={() =>
                    onChange(photos.filter((other) => other !== uri))
                  }
                />
              )}
            </View>
          ))}
        </View>
      ) : null}
      <AddPhotoButtons
        room={MAX_BILLS - photos.length}
        disabled={disabled}
        onPicked={(added) => onChange([...photos, ...added])}
      />
    </View>
  );
}

/** Nothing when there is no room for another photo. */
export function AddPhotoButtons({
  room,
  disabled,
  onPicked,
}: {
  room: number;
  disabled: boolean;
  onPicked: (uris: string[]) => void;
}): ReactElement | null {
  const [isPicking, setIsPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLocked = useRef(false);

  async function pick(source: "camera" | "library"): Promise<void> {
    if (isLocked.current) return;
    isLocked.current = true;
    setIsPicking(true);
    setError(null);
    try {
      const uris = await pickBillPhotos(source, room);
      if (uris.length > 0) onPicked(uris);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to open that photo.",
      );
    } finally {
      isLocked.current = false;
      setIsPicking(false);
    }
  }

  if (room <= 0) return null;
  return (
    <>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label="Take photo"
          disabled={disabled || isPicking}
          onPress={() => void pick("camera")}
          style={styles.action}
        />
        <Button
          variant="secondary"
          label="Choose photos"
          disabled={disabled || isPicking}
          onPress={() => void pick("library")}
          style={styles.action}
        />
      </View>
      {error ? <Notice tone="problem">{error}</Notice> : null}
    </>
  );
}

const styles = StyleSheet.create({
  picker: { gap: 10 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photo: {
    width: 92,
    height: 120,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
