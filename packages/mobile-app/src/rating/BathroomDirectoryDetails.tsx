import {
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { indoorSteps } from "../main/indoor";
import {
  formatHoursInterval,
  verifiedLine
} from "../main/hoursFormat";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  accessibilityKeys,
  amenityKeys,
  type Bathroom,
  type FeatureKey
} from "../main/types";
import {
  FeatureReportEditor,
  featureLabels
} from "./FeatureReportEditor";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

type Props = {
  bathroom: Bathroom;
  installationId: string;
  accessToken: string | null;
  onBathroomUpdated: (bathroom: Bathroom) => void;
  directionError: string;
  onOpenDirections: () => void;
  showDirections?: boolean;
};

const weekdayLabels: Record<
  "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat",
  string
> = {
  sun: "Sunday",
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday"
};

// Missing information is shown as "Unknown", never as unavailable.
export function featureStatus(
  value: boolean | null | undefined
) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return "Unknown";
}

export function reportCountLabel(
  tally: { yes: number; no: number } | undefined
) {
  if (!tally) return "";
  const total = tally.yes + tally.no;
  return ` · ${total} user report${total === 1 ? "" : "s"}`;
}

function DirectoryFeatureList({
  title,
  keys,
  values,
  reports,
  description
}: {
  title: string;
  keys: FeatureKey[];
  values: Partial<Record<FeatureKey, boolean | null>> | null;
  reports: Bathroom["featureReports"];
  description?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {description ? (
        <Text style={styles.sectionNote}>{description}</Text>
      ) : null}
      {keys.map((key) => (
        <Text key={key} style={styles.featureLine}>
          {featureLabels[key]}: {featureStatus(values?.[key])}
          <Text style={styles.reportCount}>
            {reportCountLabel(reports[key])}
          </Text>
        </Text>
      ))}
    </View>
  );
}

export function BathroomDirectoryDetails({
  bathroom,
  installationId,
  accessToken,
  onBathroomUpdated,
  directionError,
  onOpenDirections,
  showDirections = true
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insideSteps =
    bathroom.directoryVerified || bathroom.indoorDirections
      ? indoorSteps(bathroom)
      : [];
  return (
    <>
      <Text style={styles.directoryStatus}>
        {bathroom.directoryVerified
          ? verifiedLine(bathroom)
          : "Directory information is unverified. Confirm details locally before relying on them."}
      </Text>

      <View style={styles.hoursCard}>
        <Text style={styles.sectionTitle}>Operating hours</Text>
        <Text
          style={[
            styles.openState,
            bathroom.openStatus === "open" &&
              styles.openStateOpen,
            bathroom.openStatus === "closed" &&
              styles.openStateClosed
          ]}>
          {bathroom.openStatus === "open"
            ? "Expected to be open"
            : bathroom.openStatus === "closed"
              ? "Expected to be closed"
              : "Hours unknown"}
        </Text>
        {bathroom.hours && bathroom.directoryVerified
          ? Object.entries(bathroom.hours).map(
              ([day, intervals]) => (
                <Text key={day} style={styles.hoursLine}>
                  {
                    weekdayLabels[
                      day as keyof typeof weekdayLabels
                    ]
                  }
                  :{" "}
                  {intervals === null
                    ? "Unknown"
                    : intervals.length === 0
                      ? "Closed"
                      : intervals
                          .map(({ open, close }) =>
                            formatHoursInterval(open, close)
                          )
                          .join(", ")}
                </Text>
              )
            )
          : null}
        {bathroom.timezone && bathroom.directoryVerified ? (
          <Text style={styles.sectionNote}>
            Local time: {bathroom.timezone}
          </Text>
        ) : null}
        {bathroom.buildingHoursInfo ? (
          <Text style={styles.sectionNote}>
            {bathroom.buildingHoursInfo}
          </Text>
        ) : null}
      </View>

      {showDirections ? (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={onOpenDirections}
            style={({ pressed }) => [
              styles.directionsButton,
              pressed && styles.pressed
            ]}>
            <MaterialCommunityIcons
              name="directions"
              size={20}
              color={colors.onBlue}
            />
            <Text style={styles.directionsText}>
              Get directions
            </Text>
          </Pressable>
          <Text style={styles.sectionNote}>
            ToiletTracker will create an in-app walking route
            using your current location.
          </Text>
          {directionError ? (
            <Text
              accessibilityRole="alert"
              style={styles.errorText}>
              {directionError}
            </Text>
          ) : null}
        </>
      ) : null}
      {insideSteps.length ? (
        <View style={styles.hoursCard}>
          <Text style={styles.sectionTitle}>
            Inside the building
          </Text>
          {insideSteps.map((step) => (
            <Text key={step} style={styles.hoursLine}>
              {step}
            </Text>
          ))}
          <Text style={styles.sectionNote}>
            {bathroom.directoryVerified
              ? 'From Cal Poly Facilities\' building floor plans (2023 space survey; drafts for reference). Floors marked "estimated" come from the room number. Hillside buildings may enter on an upper floor.'
              : "Location details come from a historical campus plan. Current signage and access are unverified."}
          </Text>
        </View>
      ) : null}

      <DirectoryFeatureList
        title="Restroom type and features"
        keys={amenityKeys}
        values={bathroom.amenities}
        reports={bathroom.featureReports}
        description={`Restroom type: ${
          bathroom.restroomType?.replace("-", " ") || "Unknown"
        }`}
      />

      <DirectoryFeatureList
        title="Accessibility"
        keys={accessibilityKeys}
        values={bathroom.accessibility}
        reports={bathroom.featureReports}
      />
      <Text style={styles.sectionNote}>
        Features marked with user reports come from people who
        visited. Unknown does not mean a feature is unavailable.
      </Text>
      <FeatureReportEditor
        bathroom={bathroom}
        installationId={installationId}
        accessToken={accessToken}
        onBathroomUpdated={onBathroomUpdated}
      />
    </>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    pressed: { opacity: 0.7 },
    directoryStatus: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 10
    },
    hoursCard: {
      marginTop: 16,
      padding: 14,
      backgroundColor: colors.card,
      borderRadius: 14,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2
    },
    sectionCard: {
      marginTop: 18,
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.card,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2
    },
    sectionTitle: {
      color: colors.label,
      fontSize: 16,
      fontWeight: "700",
      marginBottom: 8
    },
    sectionNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 5
    },
    openState: {
      color: colors.secondaryLabel,
      fontSize: 15,
      fontWeight: "700",
      marginBottom: 7
    },
    openStateOpen: { color: colors.greenText },
    openStateClosed: { color: colors.redText },
    hoursLine: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19
    },
    featureLine: {
      color: colors.label,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 4
    },
    reportCount: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "400"
    },
    directionsButton: {
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.greenText,
      borderRadius: 12,
      marginTop: 12
    },
    directionsText: {
      color: colors.onBlue,
      fontSize: 15,
      fontWeight: "700"
    },
    errorText: {
      color: colors.redText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 14
    }
  });
