import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  SectionList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { cardShadow, radius } from "../main/theme";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import type { Bathroom, Coordinates } from "../main/types";
import {
  distanceToBathroom,
  filterAndSortBathrooms,
  formatDistance,
  formatWalkLabel,
  groupByBuilding,
  locationHelp,
  type LocationState,
  hasVerifiedCampusSafetyInfo,
  type AccessibilityFilter,
  type AmenityFilter,
  type BathroomSort,
  type BusynessFilter,
  type CleanlinessFilter
} from "../main/discovery";
import { CampusMap, getBathroomMapLocation } from "./CampusMap";
import {
  NavigationView,
  type FollowMode
} from "../navigation/NavigationView";
import { useDeviceHeading } from "../navigation/useDeviceHeading";
import { useNavigationTracking } from "../navigation/useNavigationTracking";
import { BottomSheet } from "./BottomSheet";
import { IssueBadge } from "./IssueBadge";
import { availabilityLabel } from "../main/issues";
import {
  exploreMapFraming,
  type RecenterPress
} from "./mapFraming";
import type { SheetDetent } from "./sheetDetents";
import {
  routeUpdateFor,
  selectedBathroomFor,
  type RouteUpdate
} from "./placeCard";
import { BathroomDetailsScreen } from "../rating/BathroomDetailsScreen";
import { useAppData } from "../main/AppProvider";
import {
  fetchFavorites,
  setFavorite,
  type WalkingRoute
} from "../main/api";
import { withFavoritesSection } from "../main/favorites";
import { indoorSteps } from "../main/indoor";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";
import { AccountPanel } from "../main/AccountPanel";

type Props = {
  bathrooms: Bathroom[];
};

type LocationStatus = LocationState;

const busynessFilters: Exclude<BusynessFilter, "any" | null>[] =
  ["Low", "Medium", "High"];
const accessibilityFilters: AccessibilityFilter[] = [
  "wheelchairAccessible",
  "grabBars",
  "accessibleSink",
  "stepFreeRoute"
];
const amenityFilters: AmenityFilter[] = [
  "babyChanging",
  "menstrualProducts",
  "hooks",
  "shelves"
];
const filterLabels: Record<string, string> = {
  "single-stall": "Single stall",
  "multi-stall": "Multi-stall",
  wheelchairAccessible: "Wheelchair accessible",
  grabBars: "Grab bars",
  accessibleSink: "Accessible sink",
  stepFreeRoute: "Step-free route",
  babyChanging: "Baby changing",
  menstrualProducts: "Menstrual products",
  hooks: "Hooks",
  shelves: "Shelves"
};

function restroomRoomLabel(name: string) {
  return (
    name.replace(/^All-gender restrooms?\s*·\s*/i, "") ||
    "Room information unavailable"
  );
}

export function CampusMapScreen({ bathrooms }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    installationId,
    accessToken,
    saveAccessToken,
    updateBathroom
  } = useAppData();
  const [sheetDetent, setSheetDetent] =
    useState<SheetDetent>("medium");
  // Starred bathrooms, saved to the signed-in account.
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(
    () => new Set()
  );
  useEffect(() => {
    if (!accessToken) {
      setFavoriteIds(new Set());
      return undefined;
    }
    let active = true;
    fetchFavorites(accessToken)
      .then((ids) => {
        if (active) setFavoriteIds(new Set(ids));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accessToken]);
  function toggleFavorite(bathroomId: string) {
    if (!accessToken) {
      setAccountOpen(true);
      return;
    }
    const favorite = !favoriteIds.has(bathroomId);
    const previous = favoriteIds;
    const next = new Set(previous);
    if (favorite) next.add(bathroomId);
    else next.delete(bathroomId);
    setFavoriteIds(next);
    setFavorite(bathroomId, favorite, accessToken)
      .then((ids) => setFavoriteIds(new Set(ids)))
      .catch(() => setFavoriteIds(previous));
  }
  const [accountOpen, setAccountOpen] = useState(false);
  const [navTarget, setNavTarget] = useState<{
    name: string;
    indoorSteps: string[];
    destination: Coordinates;
    origin: Coordinates;
    route: WalkingRoute;
  } | null>(null);
  const [followMode, setFollowMode] =
    useState<FollowMode>("follow");
  const navigating = navTarget !== null;
  const tracking = useNavigationTracking({
    active: navigating,
    initialRoute: navTarget?.route ?? null,
    initialLocation: navTarget?.origin ?? null,
    destination: navTarget?.destination ?? null
  });
  const { heading: deviceHeading, requestCompass } =
    useDeviceHeading(navigating);
  const navHeading = deviceHeading ?? tracking.courseHeading;
  const navHeadingRef = useRef(navHeading);
  navHeadingRef.current = navHeading;
  const stopFollowing = useCallback(
    () => setFollowMode("free"),
    []
  );
  const ignoreSelect = useCallback(() => {}, []);

  async function handleCompassPress() {
    if (followMode === "free") setFollowMode("follow");
    else if (followMode === "follow") {
      await requestCompass();
      // Without a compass (desktop, or access refused) stay north-up.
      setFollowMode(
        navHeadingRef.current === null ? "follow" : "heading"
      );
    } else setFollowMode("follow");
  }

  function endNavigation() {
    setNavTarget(null);
    setFollowMode("follow");
    setWalkingRoute(null);
  }
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState<Coordinates | null>(
    null
  );
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>("idle");
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [selectedBathroomId, setSelectedBathroomId] = useState<
    string | null
  >(null);
  const [cleanlinessFilter, setCleanlinessFilter] =
    useState<CleanlinessFilter>("any");
  const [busynessFilter, setBusynessFilter] =
    useState<BusynessFilter>("any");
  const [restroomTypes, setRestroomTypes] = useState<
    Array<"single-stall" | "multi-stall">
  >([]);
  const [accessibility, setAccessibility] = useState<
    AccessibilityFilter[]
  >([]);
  const [amenities, setAmenities] = useState<AmenityFilter[]>(
    []
  );
  const [
    verifiedCampusSafetyInfo,
    setVerifiedCampusSafetyInfo
  ] = useState(false);
  const [sort, setSort] = useState<BathroomSort>("recommended");
  const [walkingRoute, setWalkingRoute] =
    useState<WalkingRoute | null>(null);

  function toggleValue<T extends string>(
    current: T[],
    value: T,
    update: (next: T[]) => void
  ) {
    update(
      current.includes(value)
        ? current.filter((entry) => entry !== value)
        : [...current, value]
    );
  }

  // The newest location request wins: the automatic request on open can
  // finish after a later tap on Use location.
  const locationRequest = useRef(0);

  async function locateUser(
    keepSelection = false
  ): Promise<Coordinates | null> {
    if (!keepSelection) setSelectedBathroomId(null);
    const request = ++locationRequest.current;
    const isLatest = () => request === locationRequest.current;
    setLocationStatus("loading");
    try {
      const permission =
        await Location.requestForegroundPermissionsAsync();
      if (!isLatest()) return null;
      setCanAskAgain(permission.canAskAgain);
      if (permission.status !== "granted") {
        setLocation(null);
        setLocationStatus("denied");
        return null;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      if (!isLatest()) return null;
      const coordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      setLocation(coordinates);
      setLocationStatus("granted");
      return coordinates;
    } catch {
      if (!isLatest()) return null;
      setLocation(null);
      setLocationStatus("unavailable");
      return null;
    }
  }

  // Ask for location as soon as the app opens: the system prompt on phones,
  // the browser's permission popup on computers.
  useEffect(() => {
    void locateUser(true);
  }, []);

  const needsSettings =
    Platform.OS !== "web" &&
    locationStatus === "denied" &&
    !canAskAgain;
  const locationHelpText = locationHelp(
    Platform.OS,
    locationStatus,
    canAskAgain
  );

  const orderedBathrooms = useMemo(
    () =>
      filterAndSortBathrooms(
        bathrooms,
        search,
        location,
        cleanlinessFilter,
        busynessFilter,
        {
          restroomTypes,
          accessibility,
          amenities,
          verifiedCampusSafetyInfo,
          sort
        }
      ),
    [
      accessibility,
      amenities,
      bathrooms,
      busynessFilter,
      cleanlinessFilter,
      location,
      restroomTypes,
      search,
      sort,
      verifiedCampusSafetyInfo
    ]
  );
  const visibleBathrooms = useMemo(
    () => orderedBathrooms.map(({ bathroom }) => bathroom),
    [orderedBathrooms]
  );
  const selectedBathroom = selectedBathroomFor(
    bathrooms,
    selectedBathroomId
  );
  const destinationOnly = useMemo(
    () => (selectedBathroom ? [selectedBathroom] : []),
    [selectedBathroom]
  );
  const focusedBathroomId = selectedBathroom?.id ?? null;
  // Read by late directions callbacks, which may come from a card that is gone.
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = focusedBathroomId;
  const selectedDistance = selectedBathroom
    ? distanceToBathroom(location, selectedBathroom)
    : null;

  function handleRouteUpdate(
    update: RouteUpdate & { origin?: Coordinates }
  ) {
    const result = routeUpdateFor(
      selectedIdRef.current,
      update
    );
    if (!result.apply) return;
    setWalkingRoute(result.route);
    if (result.route && update.origin) {
      setLocation(update.origin);
      setLocationStatus("granted");
    }
  }
  const hasActiveFilters =
    cleanlinessFilter !== "any" ||
    busynessFilter !== "any" ||
    restroomTypes.length > 0 ||
    accessibility.length > 0 ||
    amenities.length > 0 ||
    verifiedCampusSafetyInfo ||
    sort !== "recommended";
  // What the map is showing; a "center on me" press lasts until this changes.
  const mapViewKey = JSON.stringify([
    search.trim(),
    cleanlinessFilter,
    busynessFilter,
    restroomTypes,
    accessibility,
    amenities,
    verifiedCampusSafetyInfo,
    sort,
    focusedBathroomId
  ]);
  const [recenterPress, setRecenterPress] =
    useState<RecenterPress | null>(null);
  const mapFraming = exploreMapFraming({
    search,
    hasActiveFilters,
    viewKey: mapViewKey,
    recenter: recenterPress
  });
  function centerOnMe() {
    if (needsSettings) {
      void Linking.openSettings();
      return;
    }
    setRecenterPress((current) => ({
      count: (current?.count ?? 0) + 1,
      viewKey: mapViewKey
    }));
    void locateUser(true);
  }
  // The "Your location" pill is a switch: on → off clears the location
  // (cancelling any lookup still in flight); off → on asks for it again.
  function toggleLocation() {
    if (location && locationStatus === "granted") {
      locationRequest.current += 1;
      setLocation(null);
      setLocationStatus("idle");
      setRecenterPress(null);
      return;
    }
    if (needsSettings) void Linking.openSettings();
    else void locateUser();
  }
  const bathroomSections = useMemo(
    () =>
      withFavoritesSection(
        groupByBuilding(orderedBathrooms),
        favoriteIds
      ),
    [orderedBathrooms, favoriteIds]
  );

  function clearFilters() {
    setCleanlinessFilter("any");
    setBusynessFilter("any");
    setRestroomTypes([]);
    setAccessibility([]);
    setAmenities([]);
    setVerifiedCampusSafetyInfo(false);
    setSort("recommended");
  }

  // Apple Maps-style: open the bathroom as a place card in the sheet instead of
  // navigating away from the map.
  function selectBathroom(id: string) {
    setSelectedBathroomId(id);
    setWalkingRoute(null);
    setSheetDetent((current) =>
      current === "small" ? "medium" : current
    );
  }

  function closePlaceCard() {
    setSelectedBathroomId(null);
    setWalkingRoute(null);
  }

  const locationLabel = {
    idle: "Use location",
    loading: "Locating",
    granted: "Your location",
    denied: needsSettings ? "Open Settings" : "Location off",
    unavailable: "Location unavailable"
  }[locationStatus];
  const locationDescription = {
    idle: "Location is optional. Tap to allow location access and see distances.",
    loading: "Checking optional location permission.",
    granted:
      "Distances are shown. Tap to turn your location off.",
    denied: "Map and search still work without location.",
    unavailable: "Map and search still work without location."
  }[locationStatus];

  return (
    <View style={styles.screen}>
      <View style={styles.mapArea}>
        <CampusMap
          bathrooms={
            navigating ? destinationOnly : visibleBathrooms
          }
          location={location}
          selectedBathroomId={focusedBathroomId}
          routeCoordinates={
            (navigating ? tracking.route : walkingRoute)
              ?.coordinates ?? null
          }
          onSelectBathroom={
            navigating ? ignoreSelect : selectBathroom
          }
          navigation={
            navigating && navTarget
              ? {
                  location:
                    tracking.location ?? navTarget.origin,
                  heading: navHeading,
                  follow: followMode !== "free",
                  headingUp: followMode === "heading"
                }
              : null
          }
          onUserPan={stopFollowing}
          fitToPins={mapFraming.fitToPins}
          centerOnUser={mapFraming.centerOnUser}
          recenter={mapFraming.recenter}
        />
        {navigating ? null : (
          <View style={styles.searchBar}>
            <MaterialCommunityIcons
              name="magnify"
              size={20}
              color={colors.tertiaryLabel}
            />
            <TextInput
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                closePlaceCard();
              }}
              placeholder="Search bathrooms or buildings"
              placeholderTextColor={colors.tertiaryLabel}
              selectionColor={colors.blue}
              cursorColor={colors.blue}
              returnKeyType="search"
              accessibilityLabel="Search bathrooms or buildings"
              style={styles.searchInput}
            />
            {search ? (
              <Pressable
                onPress={() => {
                  setSearch("");
                  closePlaceCard();
                }}
                accessibilityRole="button"
                accessibilityLabel="Clear bathroom search"
                hitSlop={8}>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={19}
                  color={colors.secondaryLabel}
                />
              </Pressable>
            ) : null}
          </View>
        )}
        {navigating ? null : (
          <View style={styles.mapTag}>
            <Text style={styles.mapTagText}>
              BUILDING-CENTER PINS
            </Text>
          </View>
        )}
        {navigating ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Center map on my location"
            accessibilityState={{
              disabled: locationStatus === "loading"
            }}
            disabled={locationStatus === "loading"}
            onPress={centerOnMe}
            style={styles.centerOnMeButton}>
            {locationStatus === "loading" ? (
              <ActivityIndicator
                size="small"
                color={colors.blue}
              />
            ) : (
              <MaterialCommunityIcons
                name={
                  mapFraming.centerOnUser
                    ? "crosshairs-gps"
                    : "crosshairs"
                }
                size={22}
                color={colors.blue}
              />
            )}
          </Pressable>
        )}
      </View>

      {navigating && navTarget && tracking.route ? (
        <NavigationView
          route={tracking.route}
          progress={tracking.progress}
          destinationName={navTarget.name}
          indoorSteps={navTarget.indoorSteps}
          followMode={followMode}
          error={tracking.error}
          onCompassPress={() => {
            void handleCompassPress();
          }}
          onEnd={endNavigation}
        />
      ) : null}
      {navigating ? null : (
        <BottomSheet
          detent={sheetDetent}
          onDetentChange={setSheetDetent}
          header={
            selectedBathroom ? (
              <View style={styles.placeHeader}>
                <View style={styles.headerText}>
                  <Text
                    style={styles.placeTitle}
                    numberOfLines={2}>
                    {selectedBathroom.building}
                  </Text>
                  <Text
                    style={styles.placeSubtitle}
                    numberOfLines={1}>
                    All-gender restroom ·{" "}
                    {restroomRoomLabel(selectedBathroom.name)}
                  </Text>
                  <Text
                    style={[
                      styles.walkLabel,
                      styles.placeWalkLabel,
                      selectedDistance === null &&
                        styles.walkLabelOff
                    ]}
                    numberOfLines={1}>
                    {formatWalkLabel(selectedDistance)}
                  </Text>
                </View>
                <FavoriteStar
                  favorite={favoriteIds.has(
                    selectedBathroom.id
                  )}
                  name={selectedBathroom.building}
                  onPress={() =>
                    toggleFavorite(selectedBathroom.id)
                  }
                  size={22}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close bathroom details"
                  onPress={closePlaceCard}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.closeButton,
                    pressed && styles.rowPressed
                  ]}>
                  <MaterialCommunityIcons
                    name="close"
                    size={18}
                    color={colors.secondaryLabel}
                  />
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.panelHeader}>
                  <View style={styles.headerText}>
                    <Text style={styles.panelTitle}>
                      Bathrooms
                    </Text>
                    <Text style={styles.panelSubtitle}>
                      {sort === "distance" && location
                        ? "Sorted by distance"
                        : sort === "rating"
                          ? "Sorted by cleanliness rating"
                          : "Sorted A-Z by building"}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      accessToken
                        ? "Open your account"
                        : "Sign in or open account"
                    }
                    onPress={() => setAccountOpen(true)}
                    style={styles.accountButton}>
                    <MaterialCommunityIcons
                      name={
                        accessToken
                          ? "account-circle"
                          : "account-circle-outline"
                      }
                      size={30}
                      color={colors.blue}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      location
                        ? "Turn off my location"
                        : "Use my current location"
                    }
                    accessibilityHint={locationDescription}
                    accessibilityState={{
                      disabled: locationStatus === "loading",
                      checked: location !== null
                    }}
                    disabled={locationStatus === "loading"}
                    onPress={toggleLocation}
                    style={styles.locationButton}>
                    {locationStatus === "loading" ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.blue}
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name={
                          location
                            ? "crosshairs-gps"
                            : "map-marker-off-outline"
                        }
                        size={16}
                        color={
                          location
                            ? colors.blue
                            : colors.secondaryLabel
                        }
                      />
                    )}
                    <Text style={styles.locationText}>
                      {locationLabel}
                    </Text>
                  </Pressable>
                </View>
                {locationHelpText ? (
                  <Text
                    accessibilityRole="alert"
                    style={styles.permissionNote}>
                    {locationHelpText}
                  </Text>
                ) : null}
              </>
            )
          }>
          {selectedBathroom && installationId ? (
            <BathroomDetailsScreen
              key={selectedBathroom.id}
              variant="sheet"
              bathroom={selectedBathroom}
              installationId={installationId}
              accessToken={accessToken}
              onAuthenticated={saveAccessToken}
              onClose={closePlaceCard}
              onBathroomUpdated={updateBathroom}
              distanceLabel={
                selectedDistance !== null
                  ? formatDistance(selectedDistance)
                  : null
              }
              onRouteChange={handleRouteUpdate}
              onRequestExpand={() => setSheetDetent("large")}
              onStartNavigation={({ origin, route }) => {
                const destination =
                  getBathroomMapLocation(selectedBathroom);
                if (!destination) return;
                setFollowMode("follow");
                setNavTarget({
                  name: selectedBathroom.building,
                  indoorSteps: indoorSteps(selectedBathroom),
                  destination,
                  origin,
                  route
                });
              }}
            />
          ) : (
            <>
              <View
                style={styles.filters}
                accessibilityLabel="Bathroom filters">
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: sort === "distance"
                  }}
                  onPress={() =>
                    setSort((current) =>
                      current === "distance"
                        ? "recommended"
                        : "distance"
                    )
                  }
                  style={[
                    styles.filterChip,
                    sort === "distance" && styles.filterSelected
                  ]}>
                  <Text
                    style={[
                      styles.filterText,
                      sort === "distance" &&
                        styles.filterTextSelected
                    ]}>
                    Nearest
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: sort === "rating"
                  }}
                  onPress={() =>
                    setSort((current) =>
                      current === "rating"
                        ? "recommended"
                        : "rating"
                    )
                  }
                  style={[
                    styles.filterChip,
                    sort === "rating" && styles.filterSelected
                  ]}>
                  <Text
                    style={[
                      styles.filterText,
                      sort === "rating" &&
                        styles.filterTextSelected
                    ]}>
                    Top rated
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: cleanlinessFilter === "four-plus"
                  }}
                  onPress={() =>
                    setCleanlinessFilter((current) =>
                      current === "four-plus"
                        ? "any"
                        : "four-plus"
                    )
                  }
                  style={[
                    styles.filterChip,
                    cleanlinessFilter === "four-plus" &&
                      styles.filterSelected
                  ]}>
                  <Text
                    style={[
                      styles.filterText,
                      cleanlinessFilter === "four-plus" &&
                        styles.filterTextSelected
                    ]}>
                    Cleanliness 4+
                  </Text>
                </Pressable>
                {busynessFilters.map((level) => (
                  <Pressable
                    key={level}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: busynessFilter === level
                    }}
                    onPress={() =>
                      setBusynessFilter((current) =>
                        current === level ? "any" : level
                      )
                    }
                    style={[
                      styles.filterChip,
                      busynessFilter === level &&
                        styles.filterSelected
                    ]}>
                    <Text
                      style={[
                        styles.filterText,
                        busynessFilter === level &&
                          styles.filterTextSelected
                      ]}>
                      {level}
                    </Text>
                  </Pressable>
                ))}
                {(["single-stall", "multi-stall"] as const).map(
                  (value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: restroomTypes.includes(value)
                      }}
                      onPress={() =>
                        toggleValue(
                          restroomTypes,
                          value,
                          setRestroomTypes
                        )
                      }
                      style={[
                        styles.filterChip,
                        restroomTypes.includes(value) &&
                          styles.filterSelected
                      ]}>
                      <Text
                        style={[
                          styles.filterText,
                          restroomTypes.includes(value) &&
                            styles.filterTextSelected
                        ]}>
                        {filterLabels[value]}
                      </Text>
                    </Pressable>
                  )
                )}
                {accessibilityFilters.map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: accessibility.includes(value)
                    }}
                    onPress={() =>
                      toggleValue(
                        accessibility,
                        value,
                        setAccessibility
                      )
                    }
                    style={[
                      styles.filterChip,
                      accessibility.includes(value) &&
                        styles.filterSelected
                    ]}>
                    <Text
                      style={[
                        styles.filterText,
                        accessibility.includes(value) &&
                          styles.filterTextSelected
                      ]}>
                      {filterLabels[value]}
                    </Text>
                  </Pressable>
                ))}
                {amenityFilters.map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: amenities.includes(value)
                    }}
                    onPress={() =>
                      toggleValue(
                        amenities,
                        value,
                        setAmenities
                      )
                    }
                    style={[
                      styles.filterChip,
                      amenities.includes(value) &&
                        styles.filterSelected
                    ]}>
                    <Text
                      style={[
                        styles.filterText,
                        amenities.includes(value) &&
                          styles.filterTextSelected
                      ]}>
                      {filterLabels[value]}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: verifiedCampusSafetyInfo
                  }}
                  onPress={() =>
                    setVerifiedCampusSafetyInfo(
                      (current) => !current
                    )
                  }
                  style={[
                    styles.filterChip,
                    verifiedCampusSafetyInfo &&
                      styles.filterSelected
                  ]}>
                  <Text
                    style={[
                      styles.filterText,
                      verifiedCampusSafetyInfo &&
                        styles.filterTextSelected
                    ]}>
                    Campus safety info
                  </Text>
                </Pressable>
                {hasActiveFilters ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear all bathroom filters"
                    onPress={clearFilters}
                    style={styles.clearFilters}>
                    <Text style={styles.clearFiltersText}>
                      Clear all
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text
                accessibilityRole="text"
                accessibilityLiveRegion="polite"
                style={styles.availability}>
                {availabilityLabel(
                  orderedBathrooms.length,
                  bathrooms.length
                )}
              </Text>

              {orderedBathrooms.length === 0 ? (
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons
                    name="map-search-outline"
                    size={28}
                    color={colors.tertiaryLabel}
                  />
                  <Text style={styles.emptyTitle}>
                    No bathrooms found
                  </Text>
                  <Text style={styles.emptyText}>
                    {hasActiveFilters
                      ? "No bathrooms match all selected filters. Change or clear filters to see more results."
                      : "Try another bathroom name or building."}
                  </Text>
                </View>
              ) : (
                <SectionList
                  sections={bathroomSections}
                  keyExtractor={({ bathroom }) => bathroom.id}
                  contentContainerStyle={styles.listContent}
                  keyboardShouldPersistTaps="handled"
                  // Earlier rows sit above later ones so an issue popup
                  // can open downward over the rows beneath it.
                  CellRendererComponent={({
                    index,
                    style,
                    ...cellProps
                  }) => (
                    <View
                      {...cellProps}
                      style={[style, { zIndex: 10000 - index }]}
                    />
                  )}
                  renderSectionHeader={({ section }) => (
                    <Text style={styles.buildingHeader}>
                      {section.title}
                    </Text>
                  )}
                  renderItem={({ item }) => {
                    const selected =
                      item.bathroom.id === selectedBathroomId;
                    const safetyInfoAvailable =
                      hasVerifiedCampusSafetyInfo(
                        item.bathroom
                      );
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Open ${item.bathroom.name}, ${item.bathroom.building}${safetyInfoAvailable ? ", verified campus safety information available" : ""}${item.bathroom.openIssues.length ? ", has an open maintenance issue" : ""}`}
                        onPress={() =>
                          selectBathroom(item.bathroom.id)
                        }
                        style={({ pressed }) => [
                          styles.bathroomRow,
                          selected && styles.rowSelected,
                          pressed && styles.rowPressed
                        ]}>
                        <View style={styles.pinIcon}>
                          <MaterialCommunityIcons
                            name="toilet"
                            size={17}
                            color={colors.greenText}
                          />
                        </View>
                        <View style={styles.rowText}>
                          <View style={styles.nameLine}>
                            <Text
                              style={[
                                styles.bathroomName,
                                styles.nameText
                              ]}
                              numberOfLines={1}>
                              {item.bathroom.building}
                            </Text>
                            <Text
                              style={[
                                styles.walkLabel,
                                item.distanceKilometers ===
                                  null && styles.walkLabelOff
                              ]}
                              numberOfLines={1}>
                              {formatWalkLabel(
                                item.distanceKilometers
                              )}
                            </Text>
                          </View>
                          <Text
                            style={styles.buildingName}
                            numberOfLines={1}>
                            {restroomRoomLabel(
                              item.bathroom.name
                            )}
                          </Text>
                          <Text
                            style={
                              item.bathroom.directoryVerified
                                ? styles.verifiedText
                                : styles.unverifiedText
                            }>
                            {item.bathroom.directoryVerified
                              ? "Verified directory"
                              : "Demo / unverified"}
                          </Text>
                          {safetyInfoAvailable ? (
                            <Text
                              style={
                                styles.safetyAvailableText
                              }>
                              Campus safety info
                            </Text>
                          ) : null}
                          <IssueBadge
                            issues={item.bathroom.openIssues}
                          />
                        </View>
                        <View style={styles.rowMeta}>
                          <FavoriteStar
                            favorite={favoriteIds.has(
                              item.bathroom.id
                            )}
                            name={item.bathroom.building}
                            onPress={() =>
                              toggleFavorite(item.bathroom.id)
                            }
                          />
                          <View style={styles.ratingLine}>
                            <MaterialCommunityIcons
                              name="star"
                              size={13}
                              color={colors.star}
                            />
                            <Text style={styles.ratingValue}>
                              {item.bathroom.averageCleanliness?.toFixed(
                                1
                              ) ?? "N/A"}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  }}
                />
              )}
            </>
          )}
        </BottomSheet>
      )}
      <AccountPanel
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
        onOpenBathroom={(bathroomId) => {
          setAccountOpen(false);
          selectBathroom(bathroomId);
        }}
      />
    </View>
  );
}

// Favorite toggle. Blue so it isn't mistaken for the yellow rating star.
function FavoriteStar({
  favorite,
  name,
  onPress,
  size = 20
}: {
  favorite: boolean;
  name: string;
  onPress: () => void;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: favorite }}
      accessibilityLabel={
        favorite
          ? `Remove ${name} from favorites`
          : `Add ${name} to favorites`
      }
      onPress={onPress}
      hitSlop={8}>
      <MaterialCommunityIcons
        name={favorite ? "star" : "star-outline"}
        size={size}
        color={favorite ? colors.blue : colors.tertiaryLabel}
      />
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.groupedBackground,
      position: "relative"
    },
    mapArea: { flex: 1, minHeight: 0, position: "relative" },
    placeHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      paddingBottom: 10
    },
    nameLine: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6
    },
    nameText: { flexShrink: 1 },
    walkLabel: {
      flexShrink: 0,
      overflow: "hidden",
      color: colors.greenText,
      backgroundColor: colors.greenTint,
      borderRadius: 8,
      paddingHorizontal: 6,
      paddingVertical: 2,
      fontSize: 11,
      fontWeight: "700"
    },
    walkLabelOff: {
      color: colors.secondaryLabel,
      backgroundColor: colors.fill
    },
    placeWalkLabel: {
      alignSelf: "flex-start",
      marginTop: 6,
      fontSize: 12
    },
    placeTitle: {
      color: colors.label,
      fontSize: 24,
      fontWeight: "700"
    },
    placeSubtitle: {
      color: colors.secondaryLabel,
      fontSize: 14,
      marginTop: 3
    },
    closeButton: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.fill,
      alignItems: "center",
      justifyContent: "center"
    },
    searchBar: {
      position: "absolute",
      top: 12,
      left: 16,
      right: 16,
      height: 46,
      borderRadius: radius.control + 2,
      backgroundColor: colors.card,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      elevation: 4,
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 }
    },
    searchInput: {
      flex: 1,
      color: colors.label,
      fontSize: 17,
      paddingVertical: 0,
      // Web: no browser focus box around the field (the caret shows focus).
      ...(Platform.OS === "web"
        ? ({ outlineStyle: "none", outlineWidth: 0 } as object)
        : null)
    },
    centerOnMeButton: {
      position: "absolute",
      top: 70,
      right: 16,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
      elevation: 4,
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 }
    },
    availability: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "600",
      paddingHorizontal: 2,
      paddingTop: 10,
      paddingBottom: 2
    },
    mapTag: {
      position: "absolute",
      left: 16,
      bottom: 12,
      backgroundColor: colors.card,
      borderRadius: 14,
      paddingHorizontal: 10,
      paddingVertical: 6,
      elevation: 2
    },
    mapTagText: {
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.6,
      color: colors.secondaryLabel
    },
    panelHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
      gap: 8
    },
    headerText: { flex: 1 },
    panelTitle: {
      fontSize: 22,
      lineHeight: 28,
      fontWeight: "700",
      color: colors.label
    },
    panelSubtitle: {
      fontSize: 13,
      color: colors.secondaryLabel,
      marginTop: 2
    },
    locationButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 8,
      backgroundColor: colors.fill,
      borderRadius: radius.pill
    },
    accountButton: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center"
    },
    locationText: { fontSize: 13, color: colors.label },
    permissionNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      marginTop: -7,
      marginBottom: 7
    },
    filters: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
      marginBottom: 10,
      flexShrink: 0
    },
    filterChip: {
      borderRadius: radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: colors.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.separator,
      ...cardShadow
    },
    filterSelected: {
      backgroundColor: colors.blue,
      borderColor: colors.blue
    },
    filterText: {
      color: colors.label,
      fontSize: 13,
      fontWeight: "500"
    },
    filterTextSelected: {
      color: colors.onBlue,
      fontWeight: "600"
    },
    clearFilters: { paddingHorizontal: 6, paddingVertical: 5 },
    clearFiltersText: {
      color: colors.blue,
      fontSize: 12,
      fontWeight: "600"
    },
    listContent: { paddingBottom: 12 },
    buildingHeader: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "600",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginTop: 7,
      marginBottom: 6,
      paddingHorizontal: 2
    },
    bathroomRow: {
      minHeight: 62,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: "transparent",
      backgroundColor: colors.card,
      marginBottom: 8,
      gap: 12,
      ...cardShadow
    },
    rowSelected: {
      borderColor: colors.blue,
      backgroundColor: colors.blueTint
    },
    rowPressed: { backgroundColor: colors.groupedBackground },
    pinIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.greenTint,
      alignItems: "center",
      justifyContent: "center"
    },
    rowText: { flex: 1, gap: 3 },
    bathroomName: {
      fontSize: 17,
      fontWeight: "600",
      color: colors.label
    },
    buildingName: {
      fontSize: 14,
      color: colors.secondaryLabel
    },
    verifiedText: {
      fontSize: 11,
      color: colors.greenText,
      fontWeight: "600"
    },
    unverifiedText: {
      fontSize: 11,
      color: colors.orangeText,
      fontWeight: "600"
    },
    safetyAvailableText: {
      fontSize: 11,
      color: colors.blue,
      fontWeight: "700"
    },
    rowMeta: { alignItems: "flex-end", gap: 3 },
    ratingLine: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2
    },
    ratingValue: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "600"
    },
    emptyState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      paddingBottom: 12
    },
    emptyTitle: {
      color: colors.label,
      fontWeight: "700",
      fontSize: 16
    },
    emptyText: {
      color: colors.secondaryLabel,
      fontSize: 14,
      textAlign: "center"
    }
  });
