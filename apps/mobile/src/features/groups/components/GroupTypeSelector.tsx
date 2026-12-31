import { Pressable, StyleSheet, View } from "react-native";
import type { ReactElement } from "react";
import { GROUP_TYPES, type GroupType } from "@/services/groups/group.types";
import { colors, radius } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { GroupLabel } from "@/shared/ui/GroupLabel";

const names: Record<GroupType, string> = {
  trip: "Trip",
  home: "Home",
  couple: "Couple",
  friends: "Friends",
  family: "Family",
  other: "Other",
};

export function GroupTypeSelector({
  value,
  onChange,
}: {
  value: GroupType;
  onChange: (value: GroupType) => void;
}): ReactElement {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Group type"
      style={styles.options}
    >
      {GROUP_TYPES.map((type) => {
        const isSelected = value === type;
        return (
          <Pressable
            key={type}
            accessibilityRole="radio"
            accessibilityLabel={names[type]}
            accessibilityState={{ checked: isSelected }}
            aria-checked={isSelected}
            onPress={() => onChange(type)}
            style={({ pressed }) => [
              styles.option,
              (isSelected || pressed) && styles.selected,
              isSelected && styles.outlined,
            ]}
          >
            <GroupLabel type={type} size={64} />
            <AppText variant="label" tone={isSelected ? "primary" : "ink"}>
              {names[type]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  option: {
    flexGrow: 1,
    flexBasis: "28%",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.tint },
  outlined: { borderColor: colors.primary },
});
