import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { WalkingRoute } from "../main/api";
import {
  directionRows,
  formatArrival,
  formatShortDistance,
  maneuverIcon,
  upcomingManeuvers,
  type NavigationProgress
} from "./progress";

export type FollowMode = "free" | "follow" | "heading";

type Props = {
  route: WalkingRoute;
  progress: NavigationProgress | null;
  destinationName: string;
  // Inside-the-building steps (rooms and floors), shown after arriving.
  indoorSteps?: string[];
  followMode: FollowMode;
  error: string;
  onCompassPress: () => void;
  onEnd: () => void;
};

const compassIcons: Record<
  FollowMode,
  keyof typeof MaterialCommunityIcons.glyphMap
> = {
  free: "crosshairs",
  follow: "navigation",
  heading: "compass"
};
const compassLabels: Record<FollowMode, string> = {
  free: "Re-center on your location",
  follow: "Turn the map to the direction you face",
  heading: "Show north at the top"
};

// Apple Maps-style walking navigation chrome drawn over the map.
export function NavigationView({
  route,
  progress,
  destinationName,
  indoorSteps = [],
  followMode,
  error,
  onCompassPress,
  onEnd
}: Props) {
  const [step, nextStep] = upcomingManeuvers(
    route.steps,
    progress?.stepIndex ?? 0
  );
  const arrived = progress?.arrived ?? false;
  const minutes = progress
    ? Math.max(
        arrived ? 0 : 1,
        Math.round(progress.remainingSeconds / 60)
      )
    : null;
  const miles = progress
    ? (progress.remainingMeters / 1609.344).toFixed(1)
    : null;
  // Every direction lives in a dropdown under the banner. Closed, the banner
  // still shows the next turn; open, walked steps are greyed out.
  const [listOpen, setListOpen] = useState(false);
  const rows = directionRows(
    route.steps,
    route.instructions,
    progress?.stepIndex ?? null,
    arrived
  );

  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={styles.topArea}>
        <View
          style={styles.banner}
          accessibilityRole="header"
          accessibilityLiveRegion="polite">
          <MaterialCommunityIcons
            name={
              (arrived
                ? "flag-checkered"
                : maneuverIcon(
                    step?.type ?? 0
                  )) as keyof typeof MaterialCommunityIcons.glyphMap
            }
            size={40}
            color="#fff"
          />
          <View style={styles.bannerText}>
            {arrived ? (
              <>
                <Text style={styles.bannerDistance}>
                  Arrived
                </Text>
                <Text
                  style={styles.bannerInstruction}
                  numberOfLines={2}>
                  {destinationName}
                </Text>
                {indoorSteps[0] ? (
                  <Text
                    style={styles.bannerIndoor}
                    numberOfLines={2}>
                    {indoorSteps[0]}
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.bannerDistance}>
                  {progress
                    ? formatShortDistance(
                        progress.distanceToManeuverMeters
                      )
                    : "Locating…"}
                </Text>
                <Text
                  style={styles.bannerInstruction}
                  numberOfLines={2}>
                  {step?.instruction ??
                    route.instructions[0] ??
                    `Walk to ${destinationName}`}
                </Text>
              </>
            )}
          </View>
        </View>
        {rows.length || indoorSteps.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              listOpen
                ? "Hide all directions"
                : "Show all directions"
            }
            accessibilityState={{ expanded: listOpen }}
            onPress={() => setListOpen((open) => !open)}
            style={({ pressed }) => [
              styles.thenBar,
              pressed && styles.pressed
            ]}>
            <Text style={styles.thenText} numberOfLines={1}>
              {listOpen
                ? "All directions"
                : nextStep && !arrived
                  ? `Then: ${nextStep.instruction}`
                  : "All directions"}
            </Text>
            <MaterialCommunityIcons
              name={listOpen ? "chevron-up" : "chevron-down"}
              size={20}
              color="#E5E5EA"
            />
          </Pressable>
        ) : null}
        {listOpen ? (
          <ScrollView
            style={styles.directionList}
            contentContainerStyle={styles.directionListContent}>
            {rows.map((row) => (
              <View
                key={row.key}
                accessibilityLabel={`${row.instruction}${row.status === "done" ? ", done" : row.status === "next" ? ", next" : ""}`}
                style={[
                  styles.directionRow,
                  row.status === "next" &&
                    styles.directionRowNext
                ]}>
                <MaterialCommunityIcons
                  name={
                    (row.status === "done"
                      ? "check-circle"
                      : row.icon) as keyof typeof MaterialCommunityIcons.glyphMap
                  }
                  size={22}
                  color={
                    row.status === "done"
                      ? "#8E8E93"
                      : "#3478F6"
                  }
                />
                <Text
                  style={[
                    styles.directionText,
                    row.status === "done" &&
                      styles.directionTextDone
                  ]}>
                  {row.instruction}
                </Text>
                {row.distance ? (
                  <Text
                    style={[
                      styles.directionDistance,
                      row.status === "done" &&
                        styles.directionTextDone
                    ]}>
                    {row.distance}
                  </Text>
                ) : null}
              </View>
            ))}
            {indoorSteps.length ? (
              <>
                <Text style={styles.indoorHeader}>
                  Inside the building
                </Text>
                {indoorSteps.map((step) => (
                  <View key={step} style={styles.directionRow}>
                    <MaterialCommunityIcons
                      name="stairs-up"
                      size={22}
                      color="#3478F6"
                    />
                    <Text style={styles.directionText}>
                      {step}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}
          </ScrollView>
        ) : null}
        {error ? (
          <Text style={styles.error}>{error}</Text>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={compassLabels[followMode]}
        onPress={onCompassPress}
        style={({ pressed }) => [
          styles.compassButton,
          pressed && styles.pressed
        ]}>
        <MaterialCommunityIcons
          name={compassIcons[followMode]}
          size={24}
          color={followMode === "free" ? "#475467" : "#3478F6"}
        />
      </Pressable>

      <View style={styles.bottomBar}>
        <View style={[styles.stat, styles.arrivalStat]}>
          <Text style={styles.statValue} numberOfLines={1}>
            {progress
              ? formatArrival(progress.arrival)
              : "--:--"}
          </Text>
          <Text style={styles.statLabel}>arrival</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {minutes ?? "--"}
          </Text>
          <Text style={styles.statLabel}>min</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{miles ?? "--"}</Text>
          <Text style={styles.statLabel}>mi</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel navigation"
          onPress={onEnd}
          style={({ pressed }) => [
            styles.endButton,
            pressed && styles.pressed
          ]}>
          <Text style={styles.endText}>End</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topArea: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: "#1C1C1E",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10
  },
  bannerText: { flex: 1 },
  bannerDistance: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800"
  },
  bannerInstruction: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
    marginTop: 2
  },
  thenBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    backgroundColor: "#2C2C2E"
  },
  thenText: {
    flex: 1,
    color: "#E5E5EA",
    fontSize: 14,
    fontWeight: "600"
  },
  directionList: {
    marginTop: 8,
    maxHeight: 320,
    borderRadius: 16,
    backgroundColor: "#fff",
    shadowColor: "#101828",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8
  },
  directionListContent: { paddingVertical: 6 },
  indoorHeader: {
    color: "#667085",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 2
  },
  bannerIndoor: {
    color: "#D1E4FF",
    fontSize: 15,
    fontWeight: "600",
    marginTop: 4
  },
  directionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  directionRowNext: { backgroundColor: "#EAF2FF" },
  directionText: {
    flex: 1,
    color: "#101828",
    fontSize: 15,
    fontWeight: "600"
  },
  directionTextDone: {
    color: "#8E8E93",
    textDecorationLine: "line-through"
  },
  directionDistance: { color: "#667085", fontSize: 13 },
  error: {
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#FEF3F2",
    color: "#B42318",
    fontSize: 13
  },
  compassButton: {
    position: "absolute",
    right: 16,
    bottom: 120,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#101828",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: "#fff",
    shadowColor: "#101828",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12
  },
  stat: { flex: 1, alignItems: "center" },
  arrivalStat: { flex: 1.6 },
  statValue: {
    color: "#101828",
    fontSize: 20,
    fontWeight: "800"
  },
  statLabel: { color: "#667085", fontSize: 13, marginTop: 1 },
  endButton: {
    marginLeft: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: "#E5383B"
  },
  endText: { color: "#fff", fontSize: 17, fontWeight: "800" },
  pressed: { opacity: 0.75 }
});
