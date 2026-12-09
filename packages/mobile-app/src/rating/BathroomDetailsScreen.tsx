import {
  useEffect,
  useRef,
  useState,
  type ComponentRef
} from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import {
  ApiError,
  fetchBathroom,
  fetchWalkingRoute,
  signIn,
  signUp,
  submitBathroomReview,
  type WalkingRoute
} from "../main/api";
import type {
  Bathroom,
  Busyness,
  CleanlinessRating,
  Coordinates
} from "../main/types";
import { BathroomDirectoryDetails } from "./BathroomDirectoryDetails";
import { MaintenanceReportsSection } from "./MaintenanceReportsSection";
import {
  AnonymousToggle,
  CommentField,
  ReviewsSection
} from "./ReviewsSection";
import { commentCounter, normalizeComment } from "./reviews";
import { cardShadow, radius } from "../main/theme";
import {
  CampusMap,
  getBathroomMapLocation
} from "../2d/CampusMap";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

type Props = {
  bathroom: Bathroom;
  installationId: string;
  accessToken: string | null;
  onClose: () => void;
  onBathroomUpdated: (bathroom: Bathroom) => void;
  onAuthenticated: (token: string) => Promise<void>;
  // 'sheet' renders inside the home screen's bottom sheet (Apple Maps-style
  // place card): the parent draws the title and close button, and walking
  // routes go to the main map through onRouteChange.
  variant?: "page" | "sheet";
  distanceLabel?: string | null;
  onRouteChange?: (update: {
    bathroomId: string;
    route: WalkingRoute | null;
    origin?: Coordinates;
  }) => void;
  // Sheet only: ask the parent to expand so the keyboard doesn't cover inputs.
  onRequestExpand?: () => void;
  // Sheet only: start live turn-by-turn navigation along the previewed route.
  onStartNavigation?: (start: {
    origin: Coordinates;
    route: WalkingRoute;
  }) => void;
};

const cleanlinessOptions = [1, 2, 3, 4, 5] as const;
const busynessOptions: Busyness[] = ["Low", "Medium", "High"];

function formatReportedAt(timestamp: string | null) {
  if (!timestamp) return null;
  return new Date(timestamp).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function restroomRoomLabel(name: string) {
  return (
    name.replace(/^All-gender restrooms?\s*·\s*/i, "") ||
    "Room information unavailable"
  );
}

export function BathroomDetailsScreen({
  bathroom,
  installationId,
  accessToken,
  onClose,
  onBathroomUpdated,
  onAuthenticated,
  variant = "page",
  distanceLabel = null,
  onRouteChange,
  onRequestExpand,
  onStartNavigation
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const inSheet = variant === "sheet";
  // Directions requests can finish after this card was closed or swapped.
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );
  const scrollRef =
    useRef<ComponentRef<typeof ScrollView>>(null);
  const ratingY = useRef(0);
  // Rate: open the sheet fully, then scroll to the rating form ("Rate
  // cleanliness", or sign-in if signed out). The wait lets the sheet grow.
  function scrollToRating() {
    onRequestExpand?.();
    setTimeout(
      () =>
        scrollRef.current?.scrollTo({
          y: ratingY.current,
          animated: true
        }),
      onRequestExpand ? 250 : 0
    );
  }
  const [cleanliness, setCleanliness] =
    useState<CleanlinessRating | null>(null);
  const [busyness, setBusyness] = useState<Busyness | null>(
    null
  );
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const commentTooLong = commentCounter(comment).overLimit;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authenticating, setAuthenticating] = useState(false);
  const [directionError, setDirectionError] = useState("");
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeOrigin, setRouteOrigin] =
    useState<Coordinates | null>(null);
  const [walkingRoute, setWalkingRoute] =
    useState<WalkingRoute | null>(null);
  const [routeVisible, setRouteVisible] = useState(false);

  async function handleSubmit() {
    if (
      cleanliness === null ||
      busyness === null ||
      submitting ||
      commentTooLong
    )
      return;
    setSubmitting(true);
    setError("");
    try {
      const updated = await submitBathroomReview(
        bathroom.id,
        installationId,
        cleanliness,
        busyness,
        accessToken || "",
        { comment: normalizeComment(comment), anonymous }
      );
      onBathroomUpdated(updated);
      setCleanliness(null);
      setBusyness(null);
      setComment("");
      setAnonymous(false);
      setSuccessMessage(
        "Thanks. Your rating was saved and the bathroom summary is up to date."
      );
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Your review could not be saved.";
      setError(message);
      if (
        submitError instanceof ApiError &&
        submitError.status === 409
      ) {
        try {
          onBathroomUpdated(
            await fetchBathroom(bathroom.id, installationId)
          );
        } catch (refreshError) {
          const refreshMessage =
            refreshError instanceof Error
              ? refreshError.message
              : "Bathroom details could not be refreshed.";
          setError(`${message} ${refreshMessage}`);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAuthentication(
    action: "signin" | "signup"
  ) {
    if (authenticating) return;
    setAuthenticating(true);
    setError("");
    try {
      const token =
        action === "signup"
          ? await signUp(username, password)
          : await signIn(username, password);
      await onAuthenticated(token);
      setPassword("");
      setSuccessMessage(
        action === "signup"
          ? "Account created. You can now submit a rating."
          : "Signed in. You can now submit a rating."
      );
    } catch (authenticationError) {
      setError(
        authenticationError instanceof Error
          ? authenticationError.message
          : "Unable to sign in right now."
      );
    } finally {
      setAuthenticating(false);
    }
  }

  const reportedAt = formatReportedAt(
    bathroom.busynessReportedAt
  );

  async function openDirections() {
    const destination = getBathroomMapLocation(bathroom);
    if (!destination) {
      setDirectionError(
        "Directions are unavailable because this building has no destination coordinates yet."
      );
      return;
    }
    setDirectionError("");
    setRouteLoading(true);
    try {
      let permission =
        await Location.getForegroundPermissionsAsync();
      if (
        permission.status !== "granted" &&
        permission.canAskAgain
      ) {
        permission =
          await Location.requestForegroundPermissionsAsync();
      }
      if (permission.status !== "granted") {
        setDirectionError(
          permission.canAskAgain
            ? "Location access is required to create a walking route from your current position."
            : "Location access is turned off. Enable Location for Expo Go in your device settings, then try again."
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      const origin = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      const route = await fetchWalkingRoute(
        origin,
        destination
      );
      if (!mounted.current) return;
      setRouteOrigin(origin);
      setWalkingRoute(route);
      if (onRouteChange)
        onRouteChange({
          bathroomId: bathroom.id,
          origin,
          route
        });
      else setRouteVisible(true);
    } catch {
      if (mounted.current)
        setDirectionError(
          "A walking route could not be found right now. Please try again."
        );
    } finally {
      if (mounted.current) setRouteLoading(false);
    }
  }

  function cancelRoute() {
    setRouteVisible(false);
    setWalkingRoute(null);
    setRouteOrigin(null);
    onRouteChange?.({ bathroomId: bathroom.id, route: null });
  }

  const hoursLabel =
    bathroom.openStatus === "open"
      ? "Open"
      : bathroom.openStatus === "closed"
        ? "Closed"
        : "Unknown";
  const routeMinutes = walkingRoute
    ? Math.max(1, Math.round(walkingRoute.durationSeconds / 60))
    : null;

  return (
    <View
      style={[styles.screen, inSheet && styles.screenInSheet]}>
      <Modal
        visible={
          routeVisible &&
          walkingRoute !== null &&
          routeOrigin !== null
        }
        animationType="slide"
        onRequestClose={cancelRoute}>
        <View style={styles.routeModal}>
          <View style={styles.routeModalHeader}>
            <View>
              <Text style={styles.routeModalTitle}>
                Walking route
              </Text>
              {walkingRoute ? (
                <Text style={styles.routeModalSubtitle}>
                  {Math.round(walkingRoute.distanceMeters)} m ·
                  about{" "}
                  {Math.max(
                    1,
                    Math.round(
                      walkingRoute.durationSeconds / 60
                    )
                  )}{" "}
                  min walk
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel walking route"
              onPress={cancelRoute}
              style={({ pressed }) => [
                styles.cancelRouteButton,
                pressed && styles.pressed
              ]}>
              <Text style={styles.cancelRouteText}>
                Cancel route
              </Text>
            </Pressable>
          </View>
          {walkingRoute && routeOrigin ? (
            <View style={styles.routeFullMap}>
              <CampusMap
                bathrooms={[bathroom]}
                location={routeOrigin}
                selectedBathroomId={bathroom.id}
                routeCoordinates={walkingRoute.coordinates}
                onSelectBathroom={() => {}}
              />
            </View>
          ) : null}
        </View>
      </Modal>
      {inSheet ? null : (
        <View style={styles.navigation}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to bathroom map"
            onPress={onClose}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed
            ]}>
            <MaterialCommunityIcons
              name="arrow-left"
              size={21}
              color={colors.secondaryLabel}
            />
            <Text style={styles.backText}>Map</Text>
          </Pressable>
        </View>
      )}
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={
          inSheet ? styles.sheetContent : styles.content
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={!inSheet}
        automaticallyAdjustKeyboardInsets>
        {inSheet ? (
          <>
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Walking directions to ${bathroom.building}`}
                disabled={routeLoading}
                onPress={() => {
                  void openDirections();
                }}
                style={({ pressed }) => [
                  styles.primaryAction,
                  pressed && styles.pressed
                ]}>
                {routeLoading ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.onBlue}
                  />
                ) : (
                  <MaterialCommunityIcons
                    name="walk"
                    size={18}
                    color={colors.onBlue}
                  />
                )}
                <Text style={styles.primaryActionText}>
                  {routeLoading
                    ? "Finding route…"
                    : routeMinutes
                      ? `${routeMinutes} min`
                      : "Directions"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rate this bathroom"
                onPress={scrollToRating}
                style={({ pressed }) => [
                  styles.secondaryAction,
                  pressed && styles.pressed
                ]}>
                <MaterialCommunityIcons
                  name="star-outline"
                  size={18}
                  color={colors.blue}
                />
                <Text style={styles.secondaryActionText}>
                  Rate
                </Text>
              </Pressable>
            </View>
            {directionError ? (
              <Text style={styles.errorText}>
                {directionError}
              </Text>
            ) : null}
            {walkingRoute ? (
              <View style={styles.routeSummary}>
                <View style={styles.routeSummaryHeader}>
                  <Text style={styles.routeSummaryTitle}>
                    {Math.round(walkingRoute.distanceMeters)} m
                    · about {routeMinutes} min walk
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={cancelRoute}
                    hitSlop={8}>
                    <Text style={styles.endRouteText}>
                      End route
                    </Text>
                  </Pressable>
                </View>
                {onStartNavigation && routeOrigin ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Start walking navigation to ${bathroom.building}`}
                    onPress={() =>
                      onStartNavigation({
                        origin: routeOrigin,
                        route: walkingRoute
                      })
                    }
                    style={({ pressed }) => [
                      styles.goButton,
                      pressed && styles.pressed
                    ]}>
                    <Text style={styles.goText}>Go</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View style={styles.infoStrip}>
              {[
                ["HOURS", hoursLabel],
                [
                  "CLEANLINESS",
                  bathroom.averageCleanliness
                    ? `★ ${bathroom.averageCleanliness.toFixed(1)}`
                    : "No ratings"
                ],
                ["BUSYNESS", bathroom.busyness ?? "No reports"],
                ["DISTANCE", distanceLabel ?? "—"]
              ].map(([label, value], index) => (
                <View
                  key={label}
                  style={[
                    styles.infoCell,
                    index > 0 && styles.infoCellDivider
                  ]}>
                  <Text style={styles.infoLabel}>{label}</Text>
                  <Text
                    style={styles.infoValue}
                    numberOfLines={1}>
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.kicker}>BATHROOM DETAILS</Text>
            <Text style={styles.title}>
              {bathroom.building}
            </Text>
            <Text style={styles.building}>
              All-gender restroom ·{" "}
              {restroomRoomLabel(bathroom.name)}
            </Text>
          </>
        )}

        {bathroom.demo ? (
          <Text style={styles.demoLabel}>
            DEMO LOCATION | VERIFY BEFORE USE
          </Text>
        ) : null}
        <BathroomDirectoryDetails
          bathroom={bathroom}
          installationId={installationId}
          accessToken={accessToken}
          onBathroomUpdated={onBathroomUpdated}
          directionError={inSheet ? "" : directionError}
          onOpenDirections={() => {
            void openDirections();
          }}
          showDirections={!inSheet}
        />
        {routeLoading && !inSheet ? (
          <ActivityIndicator
            size="small"
            color={colors.blue}
            style={styles.routeLoading}
          />
        ) : null}

        <View style={styles.summaryRow}>
          <View style={styles.summaryCell}>
            <View style={styles.summaryValueRow}>
              <MaterialCommunityIcons
                name="star"
                size={17}
                color={colors.star}
              />
              <Text style={styles.summaryValue}>
                {bathroom.averageCleanliness?.toFixed(1) ??
                  "N/A"}
              </Text>
            </View>
            <Text style={styles.summaryCaption}>
              {bathroom.reviewCount
                ? `${bathroom.reviewCount} ${bathroom.reviewCount === 1 ? "review" : "reviews"}`
                : "No reviews yet"}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={styles.busynessValue}>
              {bathroom.busyness || "Not reported"}
            </Text>
            <Text style={styles.summaryCaption}>
              Community busyness
            </Text>
          </View>
        </View>

        <Text style={styles.freshness}>
          {bathroom.busynessStatus === "stale"
            ? `Stale community report from ${reportedAt || "an unknown time"} | not live occupancy`
            : bathroom.busynessStatus === "current" &&
                reportedAt
              ? `Last reported ${reportedAt} | may be outdated; not live occupancy`
              : bathroom.busyness
                ? "Community report freshness is unavailable | not live occupancy"
                : "No busyness reports yet | not live occupancy"}
        </Text>

        <ReviewsSection
          bathroomId={bathroom.id}
          reviewCount={bathroom.reviewCount}
          installationId={installationId}
          accessToken={accessToken}
          refreshKey={`${bathroom.reviewCount}|${bathroom.averageCleanliness}|${bathroom.busynessReportedAt}`}
          onBathroomUpdated={onBathroomUpdated}
        />

        <View
          testID="rating-section"
          onLayout={(event) => {
            ratingY.current = event.nativeEvent.layout.y;
          }}>
          {!accessToken ? (
            <View style={styles.form}>
              <Text style={styles.formTitle}>
                Sign in to submit a rating
              </Text>
              <Text style={styles.sectionNote}>
                Create an account or sign in. Your password is
                stored as a secure hash.
              </Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Username"
                onFocus={inSheet ? onRequestExpand : undefined}
                style={styles.authInput}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder="Password"
                onFocus={inSheet ? onRequestExpand : undefined}
                style={styles.authInput}
              />
              <View style={styles.authActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={authenticating}
                  onPress={() => {
                    void handleAuthentication("signin");
                  }}
                  style={[
                    styles.authButton,
                    authenticating && styles.submitDisabled
                  ]}>
                  <Text style={styles.authButtonText}>
                    Sign in
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={authenticating}
                  onPress={() => {
                    void handleAuthentication("signup");
                  }}
                  style={[
                    styles.authButton,
                    styles.secondaryAuthButton,
                    authenticating && styles.submitDisabled
                  ]}>
                  <Text style={styles.secondaryAuthButtonText}>
                    Create account
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : bathroom.reviewedToday ? (
            <View style={styles.alreadyReviewed}>
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={19}
                color={colors.greenText}
              />
              <Text style={styles.alreadyReviewedText}>
                You&apos;ve submitted today&apos;s review for
                this bathroom.
              </Text>
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={styles.formTitle}>
                Rate cleanliness
              </Text>
              <View style={styles.stars}>
                {cleanlinessOptions.map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => setCleanliness(value)}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: cleanliness === value
                    }}
                    accessibilityLabel={`${value} out of 5 cleanliness`}
                    style={styles.starButton}>
                    <MaterialCommunityIcons
                      name={
                        cleanliness !== null &&
                        value <= cleanliness
                          ? "star"
                          : "star-outline"
                      }
                      size={30}
                      color={
                        cleanliness !== null &&
                        value <= cleanliness
                          ? colors.star
                          : colors.starEmpty
                      }
                    />
                  </Pressable>
                ))}
                <Text style={styles.ratingHint}>
                  {cleanliness === null
                    ? "Tap a star"
                    : `${cleanliness}/5`}
                </Text>
              </View>

              <Text
                style={[
                  styles.formTitle,
                  styles.busynessHeading
                ]}>
                Report busyness
              </Text>
              <View style={styles.busynessOptions}>
                {busynessOptions.map((option) => (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: busyness === option
                    }}
                    accessibilityLabel={`${option} busyness`}
                    onPress={() => setBusyness(option)}
                    style={[
                      styles.busynessOption,
                      busyness === option &&
                        styles.busynessSelected
                    ]}>
                    <Text
                      style={[
                        styles.busynessOptionText,
                        busyness === option &&
                          styles.busynessSelectedText
                      ]}>
                      {option}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text
                style={[
                  styles.formTitle,
                  styles.busynessHeading
                ]}>
                Comment
              </Text>
              <CommentField
                value={comment}
                onChange={setComment}
                onFocus={inSheet ? onRequestExpand : undefined}
              />
              <AnonymousToggle
                value={anonymous}
                onChange={setAnonymous}
              />
              <Text style={styles.formNote}>
                {anonymous
                  ? "Your review will show as Anonymous. You can still edit or delete it."
                  : "Your username will be shown with your review."}{" "}
                One review per bathroom each day.
              </Text>
              {cleanliness === null || busyness === null ? (
                <Text style={styles.sectionNote}>
                  Choose a cleanliness rating and busyness level
                  to submit.
                </Text>
              ) : null}
            </View>
          )}
        </View>

        {error ? (
          <Text
            accessibilityRole="alert"
            style={styles.errorText}>
            {error}
          </Text>
        ) : null}
        {successMessage ? (
          <Text
            accessibilityRole="alert"
            style={styles.successText}>
            {successMessage}
          </Text>
        ) : null}
        {!bathroom.reviewedToday ? (
          <Pressable
            accessibilityRole="button"
            disabled={
              cleanliness === null ||
              busyness === null ||
              submitting ||
              commentTooLong
            }
            onPress={() => {
              void handleSubmit();
            }}
            style={[
              styles.submitButton,
              (cleanliness === null ||
                busyness === null ||
                submitting ||
                commentTooLong) &&
                styles.submitDisabled
            ]}>
            {submitting ? (
              <ActivityIndicator color={colors.onBlue} />
            ) : (
              <Text style={styles.submitText}>
                Submit review
              </Text>
            )}
          </Pressable>
        ) : null}
        <Text style={styles.privacyNote}>
          Browsing needs no account; rating needs one. One
          review per installation per bathroom per LA calendar
          day; this limits repeats, but can&apos;t guarantee one
          review per person.
        </Text>

        <MaintenanceReportsSection
          bathroomId={bathroom.id}
          installationId={installationId}
          accessToken={accessToken}
          onReportsChanged={() => {
            // Best effort: the badge catches up on the next reload if this fails.
            fetchBathroom(bathroom.id, installationId)
              .then(onBathroomUpdated)
              .catch(() => {});
          }}
        />
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    sheetContent: { paddingBottom: 32 },
    actionRow: { flexDirection: "row", gap: 10, marginTop: 4 },
    primaryAction: {
      flex: 1,
      minHeight: 46,
      borderRadius: 12,
      backgroundColor: colors.blue,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7
    },
    primaryActionText: {
      color: colors.onBlue,
      fontSize: 16,
      fontWeight: "700"
    },
    secondaryAction: {
      minHeight: 46,
      paddingHorizontal: 18,
      borderRadius: 12,
      backgroundColor: colors.blueTint,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6
    },
    secondaryActionText: {
      color: colors.blue,
      fontSize: 16,
      fontWeight: "700"
    },
    routeSummary: {
      marginTop: 12,
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.groupedBackground,
      gap: 4
    },
    routeSummaryHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4
    },
    goButton: {
      minHeight: 46,
      borderRadius: 12,
      backgroundColor: colors.greenText,
      alignItems: "center",
      justifyContent: "center",
      marginVertical: 6
    },
    goText: {
      color: colors.onBlue,
      fontSize: 18,
      fontWeight: "800"
    },
    routeSummaryTitle: {
      color: colors.label,
      fontSize: 15,
      fontWeight: "700"
    },
    endRouteText: {
      color: colors.redText,
      fontSize: 14,
      fontWeight: "600"
    },
    infoStrip: {
      flexDirection: "row",
      marginTop: 14,
      paddingVertical: 12,
      borderRadius: radius.card,
      backgroundColor: colors.card,
      ...cardShadow
    },
    infoCell: { flex: 1, paddingHorizontal: 6 },
    infoCellDivider: {
      borderLeftWidth: 1,
      borderLeftColor: colors.separator
    },
    infoLabel: {
      color: colors.secondaryLabel,
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 0.4
    },
    infoValue: {
      color: colors.label,
      fontSize: 14,
      fontWeight: "600",
      marginTop: 3
    },
    screen: {
      flex: 1,
      backgroundColor: colors.groupedBackground
    },
    screenInSheet: { backgroundColor: "transparent" },
    navigation: {
      height: 54,
      justifyContent: "center",
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.fill
    },
    backButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      alignSelf: "flex-start",
      padding: 6
    },
    backText: {
      color: colors.secondaryLabel,
      fontSize: 14,
      fontWeight: "600"
    },
    pressed: { opacity: 0.7 },
    scroll: { flex: 1 },
    content: {
      paddingHorizontal: 22,
      paddingTop: 22,
      paddingBottom: 28
    },
    kicker: {
      color: colors.secondaryLabel,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 1
    },
    title: {
      color: colors.label,
      fontSize: 28,
      fontWeight: "700",
      marginTop: 8
    },
    building: {
      color: colors.secondaryLabel,
      fontSize: 17,
      marginTop: 3
    },
    demoLabel: {
      alignSelf: "flex-start",
      color: colors.orangeText,
      backgroundColor: colors.orangeTint,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.35,
      marginTop: 14
    },
    summaryRow: {
      flexDirection: "row",
      marginTop: 20,
      paddingVertical: 16,
      paddingHorizontal: 12,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...cardShadow
    },
    summaryCell: { flex: 1, alignItems: "center", gap: 4 },
    summaryValueRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4
    },
    summaryValue: {
      color: colors.label,
      fontSize: 19,
      fontWeight: "700"
    },
    summaryCaption: {
      color: colors.secondaryLabel,
      fontSize: 13
    },
    summaryDivider: {
      width: 1,
      backgroundColor: colors.separator,
      marginHorizontal: 8
    },
    busynessValue: {
      color: colors.label,
      fontSize: 15,
      fontWeight: "700",
      marginVertical: 2
    },
    freshness: {
      color: colors.secondaryLabel,
      fontSize: 14,
      marginTop: 12,
      lineHeight: 20
    },
    alreadyReviewed: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.greenTint,
      padding: 12,
      borderRadius: 12,
      marginTop: 20
    },
    alreadyReviewedText: {
      flex: 1,
      color: colors.greenText,
      fontSize: 15,
      lineHeight: 21
    },
    form: {
      marginTop: 16,
      padding: 14,
      gap: 4,
      borderRadius: radius.card,
      backgroundColor: colors.card,
      ...cardShadow
    },
    formTitle: {
      color: colors.label,
      fontSize: 17,
      fontWeight: "600"
    },
    authInput: {
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 8,
      color: colors.label,
      fontSize: 16,
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    authActions: {
      flexDirection: "row",
      gap: 10,
      marginTop: 12
    },
    authButton: {
      backgroundColor: colors.blue,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    authButtonText: { color: colors.onBlue, fontWeight: "700" },
    secondaryAuthButton: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.blue
    },
    secondaryAuthButtonText: {
      color: colors.blue,
      fontWeight: "700"
    },
    stars: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 10,
      gap: 4
    },
    starButton: { padding: 3 },
    ratingHint: {
      color: colors.secondaryLabel,
      fontSize: 14,
      marginLeft: 8
    },
    busynessHeading: { marginTop: 24 },
    busynessOptions: {
      flexDirection: "row",
      gap: 9,
      marginTop: 10
    },
    busynessOption: {
      minWidth: 74,
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 18,
      paddingHorizontal: 15,
      paddingVertical: 9
    },
    busynessSelected: {
      backgroundColor: colors.blueTint,
      borderColor: colors.blue
    },
    busynessOptionText: {
      color: colors.secondaryLabel,
      fontSize: 14,
      fontWeight: "600"
    },
    busynessSelectedText: { color: colors.blue },
    formNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 16
    },
    errorText: {
      color: colors.redText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 14
    },
    successText: {
      color: colors.greenText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 14
    },
    sectionNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 5
    },
    submitButton: {
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.blue,
      borderRadius: 14,
      marginTop: 22
    },
    submitDisabled: { opacity: 0.48 },
    submitText: {
      color: colors.onBlue,
      fontSize: 16,
      fontWeight: "700"
    },
    privacyNote: {
      color: colors.secondaryLabel,
      fontSize: 12,
      lineHeight: 18,
      textAlign: "center",
      marginTop: 15
    },
    routeLoading: { marginTop: 14 },
    routeModal: { flex: 1, backgroundColor: colors.card },
    routeModalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 18,
      paddingTop: 58,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.fill
    },
    routeModalTitle: {
      color: colors.label,
      fontSize: 20,
      fontWeight: "700"
    },
    routeModalSubtitle: {
      color: colors.secondaryLabel,
      fontSize: 14,
      marginTop: 3
    },
    cancelRouteButton: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 9,
      backgroundColor: colors.card
    },
    cancelRouteText: {
      color: colors.secondaryLabel,
      fontSize: 14,
      fontWeight: "700"
    },
    routeFullMap: { flex: 1, minHeight: 320 }
  });
