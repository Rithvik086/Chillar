import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type ReactElement } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/auth/AuthProvider";
import { readPendingInvite } from "@/features/invites/pending-invite";
import { colors, space, WIDE_SCREEN } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { PaperGrain } from "@/shared/ui/PaperGrain";
import { Wordmark } from "@/shared/ui/Wordmark";
import { HeroArtwork } from "./HeroArtwork";

export function WelcomeScreen(): ReactElement {
  const { errorMessage, isSigningIn, signInWithGoogle } = useAuth();
  const [isInvited, setIsInvited] = useState(false);
  useEffect(() => {
    void readPendingInvite().then((token) => setIsInvited(token !== null));
  }, []);
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_SCREEN;
  const headline = isWide
    ? Math.min(92, width * 0.066)
    : Math.max(41, Math.min(64, width * 0.135));

  const introduction = (
    <View style={[styles.copy, isWide && styles.wideCopy]}>
      <Wordmark height={isWide ? 38 : 30} />
      <View style={isWide ? styles.wideMessage : styles.message}>
        <AppText
          variant="display"
          style={{
            fontSize: headline,
            lineHeight: headline * 1.03,
            letterSpacing: headline * -0.045,
          }}
        >
          Every rupee has a story.
        </AppText>
        <AppText
          variant="lede"
          style={[styles.lede, isWide && styles.wideLede]}
        >
          Split trips, rent and dinners with friends. See who owes what, and
          settle up.
        </AppText>
        {isInvited ? (
          <AppText variant="strong" accessibilityLiveRegion="polite">
            You've been invited to a group. Sign in to join it.
          </AppText>
        ) : null}
        <Button
          printed
          label={isSigningIn ? "Opening Google..." : "Continue with Google"}
          busy={isSigningIn}
          onPress={() => void signInWithGoogle()}
          style={isWide ? styles.wideAction : styles.action}
        />
        {errorMessage ? (
          <AppText
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            variant="label"
            tone="negative"
          >
            {errorMessage}
          </AppText>
        ) : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={isWide ? [] : ["top"]} style={styles.page}>
      <StatusBar style="dark" />
      <PaperGrain />
      {isWide ? (
        <View style={styles.columns}>
          <ScrollView
            style={styles.column}
            contentContainerStyle={styles.wideScroll}
          >
            {introduction}
          </ScrollView>
          <View style={styles.column}>
            <HeroArtwork fullPanel />
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
          {introduction}
          <HeroArtwork />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1 },
  copy: {
    paddingHorizontal: 20,
    paddingTop: space.lg,
    paddingBottom: space.lg,
  },
  message: { gap: space.lg, marginTop: space.xl },
  lede: { maxWidth: 460 },
  columns: { flex: 1, flexDirection: "row" },
  column: { flex: 1 },
  wideScroll: { flexGrow: 1 },
  wideCopy: { flex: 1, paddingHorizontal: 56, paddingVertical: space.xxxl },
  wideMessage: {
    flex: 1,
    justifyContent: "center",
    gap: space.xl,
    paddingVertical: space.xxxl,
  },
  wideLede: { fontSize: 20, lineHeight: 32 },
  action: { maxWidth: 440 },
  wideAction: { alignSelf: "flex-start", minWidth: 260 },
});
