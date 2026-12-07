import { useCallback, useEffect, useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  deleteAccount,
  fetchMe,
  fetchMyReports,
  fetchMyReviews,
  signIn,
  signUp
} from "./api";
import { useAppData } from "./AppProvider";
import { useTheme, useThemedStyles } from "./ThemeProvider";
import type { Palette, ThemePreference } from "./palette";
import { cardShadow, radius } from "./theme";
import {
  canSubmitAccountDeletion,
  reportTone,
  type Me,
  type MyReview
} from "./account";
import type { MaintenanceReport } from "./types";
import { Stars } from "../rating/ReviewsSection";

type Props = {
  visible: boolean;
  onClose: () => void;
  onOpenBathroom: (bathroomId: string) => void;
};

const appearanceOptions: {
  value: ThemePreference;
  label: string;
}[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" }
];

function formatDate(timestamp: string) {
  return new Date(timestamp).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

export function AccountPanel({
  visible,
  onClose,
  onOpenBathroom
}: Props) {
  const { colors, preference, setPreference } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { accessToken, saveAccessToken, signOut } =
    useAppData();

  const [me, setMe] = useState<Me | null>(null);
  const [myReviews, setMyReviews] = useState<MyReview[]>([]);
  const [myReports, setMyReports] = useState<
    MaintenanceReport[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authenticating, setAuthenticating] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmUsername, setConfirmUsername] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) {
      setMe(null);
      setMyReviews([]);
      setMyReports([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [account, reviews, reports] = await Promise.all([
        fetchMe(accessToken),
        fetchMyReviews(accessToken),
        fetchMyReports(accessToken)
      ]);
      setMe(account);
      setMyReviews(reviews);
      setMyReports(reports);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Your account could not be loaded."
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (visible) void load();
  }, [visible, load]);

  async function authenticate(action: "signin" | "signup") {
    if (authenticating) return;
    setAuthenticating(true);
    setError("");
    setNotice("");
    try {
      const token =
        action === "signup"
          ? await signUp(username, password)
          : await signIn(username, password);
      await saveAccessToken(token);
      setPassword("");
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : "Unable to sign in."
      );
    } finally {
      setAuthenticating(false);
    }
  }

  async function confirmDelete() {
    if (!accessToken || !me || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteAccount(
        accessToken,
        confirmUsername.trim(),
        confirmPassword
      );
      setDeleteOpen(false);
      setConfirmUsername("");
      setConfirmPassword("");
      await signOut();
      setNotice("Your account and reviews were deleted.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Your account could not be deleted."
      );
    } finally {
      setDeleting(false);
    }
  }

  const canDelete =
    me !== null &&
    canSubmitAccountDeletion(
      me.username,
      confirmUsername,
      confirmPassword
    );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { paddingTop: insets.top + 12 }
          ]}>
          <View style={styles.header}>
            <Text style={styles.title}>Account</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close account"
              onPress={onClose}
              style={styles.closeButton}>
              <MaterialCommunityIcons
                name="close"
                size={18}
                color={colors.secondaryLabel}
              />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: insets.bottom + 32 }
            ]}
            keyboardShouldPersistTaps="handled">
            {error ? (
              <Text
                accessibilityRole="alert"
                style={styles.error}>
                {error}
              </Text>
            ) : null}
            {notice ? (
              <Text style={styles.notice}>{notice}</Text>
            ) : null}

            {accessToken ? (
              <View style={styles.card}>
                <View style={styles.identityRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(me?.username ?? "?")
                        .charAt(0)
                        .toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.identityText}>
                    <Text style={styles.caption}>
                      Signed in as
                    </Text>
                    <Text style={styles.username}>
                      {me?.username ??
                        (loading ? "…" : "Unknown")}
                    </Text>
                  </View>
                  {me?.isAdmin ? (
                    <Text style={styles.adminBadge}>Admin</Text>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void signOut();
                    setMe(null);
                  }}
                  style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>
                    Sign out
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Sign in</Text>
                <Text style={styles.caption}>
                  Sign in to rate bathrooms and see your reviews
                  and reports.
                </Text>
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Username"
                  placeholderTextColor={colors.tertiaryLabel}
                  selectionColor={colors.blue}
                  style={styles.input}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  placeholder="Password"
                  placeholderTextColor={colors.tertiaryLabel}
                  selectionColor={colors.blue}
                  style={styles.input}
                />
                <View style={styles.row}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={authenticating}
                    onPress={() => void authenticate("signin")}
                    style={[styles.primaryButton, styles.flex]}>
                    <Text style={styles.primaryButtonText}>
                      Sign in
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={authenticating}
                    onPress={() => void authenticate("signup")}
                    style={[
                      styles.secondaryButton,
                      styles.flex
                    ]}>
                    <Text style={styles.secondaryButtonText}>
                      Create account
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            <Text style={styles.sectionTitle}>Appearance</Text>
            <View
              style={styles.segmented}
              accessibilityRole="radiogroup">
              {appearanceOptions.map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected: preference === option.value
                  }}
                  accessibilityLabel={`${option.label} appearance`}
                  onPress={() => setPreference(option.value)}
                  style={[
                    styles.segment,
                    preference === option.value &&
                      styles.segmentSelected
                  ]}>
                  <Text
                    style={[
                      styles.segmentText,
                      preference === option.value &&
                        styles.segmentTextSelected
                    ]}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {accessToken ? (
              <>
                <Text style={styles.sectionTitle}>
                  My reviews ({myReviews.length})
                </Text>
                {loading && myReviews.length === 0 ? (
                  <ActivityIndicator color={colors.blue} />
                ) : null}
                {!loading && myReviews.length === 0 ? (
                  <Text style={styles.empty}>
                    You haven&apos;t reviewed a bathroom yet.
                  </Text>
                ) : null}
                {myReviews.map((review) => (
                  <Pressable
                    key={review.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${review.bathroomName}`}
                    onPress={() =>
                      onOpenBathroom(review.bathroomId)
                    }
                    style={styles.card}>
                    <View style={styles.row}>
                      <Text
                        style={[styles.cardTitle, styles.flex]}>
                        {review.bathroomName}
                      </Text>
                      {review.anonymous ? (
                        <Text style={styles.pill}>
                          Anonymous
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.row}>
                      <Stars value={review.cleanliness} />
                      <Text style={styles.pill}>
                        {review.busyness} busyness
                      </Text>
                    </View>
                    {review.comment ? (
                      <Text style={styles.body}>
                        {review.comment}
                      </Text>
                    ) : null}
                    <Text style={styles.caption}>
                      {formatDate(review.createdAt)}
                      {review.updatedAt ? " · edited" : ""}
                    </Text>
                  </Pressable>
                ))}

                <Text style={styles.sectionTitle}>
                  My maintenance reports ({myReports.length})
                </Text>
                {!loading && myReports.length === 0 ? (
                  <Text style={styles.empty}>
                    Reports you send while signed in show up
                    here.
                  </Text>
                ) : null}
                {myReports.map((report) => {
                  const tone = reportTone(report.status);
                  return (
                    <Pressable
                      key={report.id}
                      accessibilityRole="button"
                      onPress={() =>
                        onOpenBathroom(report.bathroomId)
                      }
                      style={[
                        styles.card,
                        tone === "problem" &&
                          styles.problemCard,
                        tone === "resolved" &&
                          styles.resolvedCard
                      ]}>
                      <Text style={styles.cardTitle}>
                        {report.bathroomName ??
                          report.bathroomId}
                      </Text>
                      <Text style={styles.body}>
                        {report.category}: {report.description}
                      </Text>
                      <Text
                        style={
                          tone === "resolved"
                            ? styles.resolvedText
                            : tone === "problem"
                              ? styles.problemText
                              : styles.caption
                        }>
                        {tone === "resolved"
                          ? "Resolved"
                          : tone === "problem"
                            ? "Needs attention"
                            : "Closed"}{" "}
                        · {formatDate(report.createdAt)}
                      </Text>
                    </Pressable>
                  );
                })}

                <Text style={styles.sectionTitle}>
                  Danger zone
                </Text>
                {deleteOpen ? (
                  <View
                    style={[styles.card, styles.dangerCard]}>
                    <Text style={styles.cardTitle}>
                      Delete account
                    </Text>
                    <Text style={styles.body}>
                      This permanently deletes your account and
                      all your reviews. Maintenance reports
                      stay, without your name. Type your
                      username and password to confirm.
                    </Text>
                    <TextInput
                      value={confirmUsername}
                      onChangeText={setConfirmUsername}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="Username"
                      placeholderTextColor={
                        colors.tertiaryLabel
                      }
                      accessibilityLabel="Confirm username"
                      style={styles.input}
                    />
                    <TextInput
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry
                      placeholder="Password"
                      placeholderTextColor={
                        colors.tertiaryLabel
                      }
                      accessibilityLabel="Confirm password"
                      style={styles.input}
                    />
                    <View style={styles.row}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setDeleteOpen(false)}
                        style={[
                          styles.secondaryButton,
                          styles.flex
                        ]}>
                        <Text
                          style={styles.secondaryButtonText}>
                          Cancel
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={!canDelete || deleting}
                        onPress={() => void confirmDelete()}
                        style={[
                          styles.dangerButton,
                          styles.flex,
                          (!canDelete || deleting) &&
                            styles.disabled
                        ]}>
                        {deleting ? (
                          <ActivityIndicator
                            color={colors.onBlue}
                          />
                        ) : (
                          <Text
                            style={styles.primaryButtonText}>
                            Delete permanently
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setDeleteOpen(true);
                      setNotice("");
                    }}
                    style={styles.card}>
                    <Text style={styles.dangerText}>
                      Delete account and reviews…
                    </Text>
                  </Pressable>
                )}
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
    sheet: {
      flex: 1,
      marginTop: 24,
      backgroundColor: colors.groupedBackground,
      borderTopLeftRadius: 14,
      borderTopRightRadius: 14,
      overflow: "hidden"
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 8
    },
    title: {
      color: colors.label,
      fontSize: 28,
      fontWeight: "700"
    },
    closeButton: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.fill,
      alignItems: "center",
      justifyContent: "center"
    },
    content: { paddingHorizontal: 16, gap: 10 },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.card,
      padding: 14,
      gap: 8,
      borderWidth: 1.5,
      borderColor: "transparent",
      ...cardShadow
    },
    problemCard: {
      backgroundColor: colors.redTint,
      borderColor: colors.redBorder
    },
    resolvedCard: {
      backgroundColor: colors.greenTint,
      borderColor: colors.greenBorder
    },
    dangerCard: { borderColor: colors.redBorder },
    identityRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.blue,
      alignItems: "center",
      justifyContent: "center"
    },
    avatarText: {
      color: colors.onBlue,
      fontSize: 20,
      fontWeight: "700"
    },
    identityText: { flex: 1 },
    username: {
      color: colors.label,
      fontSize: 20,
      fontWeight: "700"
    },
    adminBadge: {
      overflow: "hidden",
      color: colors.onBlue,
      backgroundColor: colors.orangeText,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      fontSize: 12,
      fontWeight: "800"
    },
    sectionTitle: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "600",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginTop: 14,
      marginLeft: 4
    },
    cardTitle: {
      color: colors.label,
      fontSize: 17,
      fontWeight: "600"
    },
    body: { color: colors.label, fontSize: 15, lineHeight: 21 },
    caption: { color: colors.secondaryLabel, fontSize: 13 },
    empty: {
      color: colors.secondaryLabel,
      fontSize: 14,
      marginLeft: 4
    },
    pill: {
      overflow: "hidden",
      color: colors.secondaryLabel,
      backgroundColor: colors.fill,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 2,
      fontSize: 12,
      fontWeight: "600"
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10
    },
    flex: { flex: 1 },
    input: {
      minHeight: 44,
      borderRadius: radius.control,
      backgroundColor: colors.groupedBackground,
      paddingHorizontal: 12,
      color: colors.label,
      fontSize: 16
    },
    primaryButton: {
      minHeight: 44,
      borderRadius: radius.control,
      backgroundColor: colors.blue,
      alignItems: "center",
      justifyContent: "center"
    },
    primaryButtonText: {
      color: colors.onBlue,
      fontSize: 16,
      fontWeight: "600"
    },
    secondaryButton: {
      minHeight: 44,
      borderRadius: radius.control,
      backgroundColor: colors.fill,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 14
    },
    secondaryButtonText: {
      color: colors.blue,
      fontSize: 16,
      fontWeight: "600"
    },
    dangerButton: {
      minHeight: 44,
      borderRadius: radius.control,
      backgroundColor: colors.red,
      alignItems: "center",
      justifyContent: "center"
    },
    dangerText: {
      color: colors.red,
      fontSize: 16,
      fontWeight: "600"
    },
    disabled: { opacity: 0.4 },
    segmented: {
      flexDirection: "row",
      backgroundColor: colors.fill,
      borderRadius: radius.control,
      padding: 2
    },
    segment: {
      flex: 1,
      minHeight: 34,
      borderRadius: radius.control - 2,
      alignItems: "center",
      justifyContent: "center"
    },
    segmentSelected: {
      backgroundColor: colors.elevatedCard,
      ...cardShadow
    },
    segmentText: {
      color: colors.label,
      fontSize: 14,
      fontWeight: "500"
    },
    segmentTextSelected: { fontWeight: "700" },
    error: { color: colors.redText, fontSize: 14 },
    notice: {
      color: colors.greenText,
      fontSize: 14,
      fontWeight: "600"
    },
    problemText: {
      color: colors.redText,
      fontSize: 13,
      fontWeight: "600"
    },
    resolvedText: {
      color: colors.greenText,
      fontSize: 13,
      fontWeight: "600"
    }
  });
