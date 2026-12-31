import { useEffect, useState, type ReactElement } from "react";
import { saveUpiId, upiIdProblem } from "@/services/profiles/upi.service";
import { Button } from "@/shared/ui/Button";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";
import { useUpiId } from "./useUpiId";

/** Lets the user add, change or remove the UPI ID that others pay them on. */
export function UpiIdForm({ userId }: { userId: string }): ReactElement | null {
  const loaded = useUpiId(userId);
  const [saved, setSaved] = useState<string | null>();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  // Only the first time, so that coming back to this screen keeps what was typed.
  const isLoaded = loaded !== undefined;
  useEffect(() => {
    if (loaded === undefined) return;
    setSaved((current) => (current === undefined ? loaded : current));
    setText((current) => current || (loaded ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded]);

  if (saved === undefined) return null;

  async function save(): Promise<void> {
    const invalid = upiIdProblem(text);
    setProblem(invalid);
    setMessage(undefined);
    if (invalid) return;
    setIsSaving(true);
    try {
      const upiId = await saveUpiId(text);
      setSaved(upiId);
      setText(upiId ?? "");
      setMessage(upiId ? "Your UPI ID is saved." : "Your UPI ID is removed.");
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "Unable to save your UPI ID.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Section title="Getting paid">
      <TextField
        label="Your UPI ID"
        value={text}
        placeholder="name@okaxis"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        keyboardType="email-address"
        maxLength={160}
        hint="People in your groups can see it, so they can pay you from Chillar. You'll find it in your UPI app's profile."
        error={problem}
        onChangeText={(value) => {
          setText(value);
          setProblem(undefined);
          setMessage(undefined);
        }}
      />
      {message ? <Notice tone="success">{message}</Notice> : null}
      {text.trim().toLowerCase() !== (saved ?? "") ? (
        <Button
          label={text.trim() === "" ? "Remove UPI ID" : "Save UPI ID"}
          busy={isSaving}
          onPress={() => void save()}
        />
      ) : null}
    </Section>
  );
}
