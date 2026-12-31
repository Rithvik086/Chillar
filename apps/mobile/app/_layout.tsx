import { useFonts } from "expo-font";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { View } from "react-native";
import type { ReactElement } from "react";
import { AuthGate } from "@/auth/AuthGate";
import { AuthProvider } from "@/auth/AuthProvider";
import { colors } from "@/shared/theme";
import { fontFiles } from "@/shared/theme/fonts";

export default function RootLayout(): ReactElement {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  // If the fonts cannot be read, the app still works in the system font.
  if (!fontsLoaded && !fontError)
    return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
