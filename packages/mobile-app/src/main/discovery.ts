import type { Bathroom, Coordinates } from "./types";
import { getBathroomMapLocation } from "../2d/mapPage.ts";

export type BathroomResult = {
  bathroom: Bathroom;
  distanceKilometers: number | null;
};

export type CleanlinessFilter = "any" | "four-plus";
export type BusynessFilter = "any" | Bathroom["busyness"];
// 'recommended' is the default A-Z order by building name.
export type BathroomSort =
  "recommended" | "distance" | "rating";
export type AccessibilityFilter =
  | "wheelchairAccessible"
  | "grabBars"
  | "accessibleSink"
  | "stepFreeRoute";
export type AmenityFilter =
  "babyChanging" | "menstrualProducts" | "hooks" | "shelves";

export function hasVerifiedCampusSafetyInfo(
  bathroom: Bathroom
) {
  return bathroom.safetyInfo.some(
    (entry) => entry.kind === "campus_source" && entry.verified
  );
}

export type DirectoryFilters = {
  restroomTypes: Array<NonNullable<Bathroom["restroomType"]>>;
  accessibility: AccessibilityFilter[];
  amenities: AmenityFilter[];
  verifiedCampusSafetyInfo: boolean;
  sort: BathroomSort;
};

const noDirectoryFilters: DirectoryFilters = {
  restroomTypes: [],
  accessibility: [],
  amenities: [],
  verifiedCampusSafetyInfo: false,
  sort: "recommended"
};

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

export function distanceBetween(
  first: Coordinates,
  second: Coordinates
) {
  const latitudeDelta = toRadians(
    second.latitude - first.latitude
  );
  const longitudeDelta = toRadians(
    second.longitude - first.longitude
  );
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(first.latitude)) *
      Math.cos(toRadians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const boundedHaversine = Math.min(1, Math.max(0, haversine));
  return (
    6371 *
    2 *
    Math.atan2(
      Math.sqrt(boundedHaversine),
      Math.sqrt(1 - boundedHaversine)
    )
  );
}

export function filterAndSortBathrooms(
  bathrooms: Bathroom[],
  search: string,
  location: Coordinates | null,
  cleanlinessFilter: CleanlinessFilter = "any",
  busynessFilter: BusynessFilter = "any",
  directoryFilters: DirectoryFilters = noDirectoryFilters
): BathroomResult[] {
  const normalizedSearch = search.trim().toLocaleLowerCase();
  return bathrooms
    .filter((bathroom) =>
      `${bathroom.name} ${bathroom.building}`
        .toLocaleLowerCase()
        .includes(normalizedSearch)
    )
    .filter(
      (bathroom) =>
        cleanlinessFilter === "any" ||
        (bathroom.averageCleanliness !== null &&
          bathroom.averageCleanliness >= 4)
    )
    .filter(
      (bathroom) =>
        busynessFilter === "any" ||
        (bathroom.busyness === busynessFilter &&
          bathroom.busynessStatus === "current")
    )
    .filter(
      (bathroom) =>
        directoryFilters.restroomTypes.length === 0 ||
        (bathroom.directoryVerified &&
          directoryFilters.restroomTypes.includes(
            bathroom.restroomType as NonNullable<
              Bathroom["restroomType"]
            >
          ))
    )
    .filter(
      (bathroom) =>
        bathroom.directoryVerified ||
        (directoryFilters.accessibility.length === 0 &&
          directoryFilters.amenities.length === 0)
    )
    .filter((bathroom) =>
      directoryFilters.accessibility.every(
        (field) =>
          bathroom.directoryVerified &&
          bathroom.accessibility?.[field] === true
      )
    )
    .filter((bathroom) =>
      directoryFilters.amenities.every(
        (field) =>
          bathroom.directoryVerified &&
          bathroom.amenities?.[field] === true
      )
    )
    .filter(
      (bathroom) =>
        !directoryFilters.verifiedCampusSafetyInfo ||
        hasVerifiedCampusSafetyInfo(bathroom)
    )
    .map((bathroom) => ({
      bathroom,
      distanceKilometers: distanceToBathroom(location, bathroom)
    }))
    .sort((first, second) => {
      if (directoryFilters.sort === "rating") {
        const firstRating =
          first.bathroom.averageCleanliness ?? -1;
        const secondRating =
          second.bathroom.averageCleanliness ?? -1;
        if (firstRating !== secondRating)
          return secondRating - firstRating;
      }
      if (directoryFilters.sort === "distance" && location) {
        const firstDistance =
          first.distanceKilometers ?? Number.POSITIVE_INFINITY;
        const secondDistance =
          second.distanceKilometers ?? Number.POSITIVE_INFINITY;
        if (firstDistance !== secondDistance)
          return firstDistance - secondDistance;
      }
      return compareAlphabetically(
        first.bathroom,
        second.bathroom
      );
    });
}

// A-Z by building (what the list shows), then by room name.
function compareAlphabetically(
  first: Bathroom,
  second: Bathroom
) {
  return (
    first.building.localeCompare(second.building) ||
    first.name.localeCompare(second.name)
  );
}

export function formatDistance(kilometers: number | null) {
  if (kilometers === null) return "Distance unavailable";
  const miles = kilometers * 0.621371;
  return miles < 0.1
    ? `${Math.round(miles * 5280)} ft away`
    : `${miles.toFixed(1)} mi away`;
}

// Walking pace used for "N min walk" (5 km/h, a typical campus walking speed).
const WALK_METERS_PER_MINUTE = 5000 / 60;

// Short label shown next to each bathroom name.
export function formatWalkLabel(kilometers: number | null) {
  if (kilometers === null) return "Turn on location";
  const miles = kilometers * 0.621371;
  const distance =
    miles < 0.1
      ? `${Math.round(miles * 5280)} ft`
      : `${miles.toFixed(1)} mi`;
  const minutes = Math.max(
    1,
    Math.round((kilometers * 1000) / WALK_METERS_PER_MINUTE)
  );
  return `${distance} · ${minutes} min walk`;
}

export type LocationState =
  "idle" | "loading" | "granted" | "denied" | "unavailable";

// What to tell people when location is off, in their platform's terms.
export function locationHelp(
  platform: string,
  status: LocationState,
  canAskAgain: boolean
): string | null {
  if (status === "unavailable") {
    return "Your location could not be found. Check that location services are on, then tap Use location.";
  }
  if (status !== "denied") return null;
  if (platform === "web") {
    return "Location is blocked in this browser. Click the icon at the left of the address bar, set Location to Allow, then tap Use location.";
  }
  if (canAskAgain)
    return "Location access was not allowed. Tap Use location to be asked again.";
  return platform === "ios"
    ? "Location is turned off for this app. Open Settings, find Expo Go (or ToiletTracker), tap Location, and choose While Using the App."
    : "Location is turned off for this app. Open Settings, then Apps, find Expo Go (or ToiletTracker), and allow Location under Permissions.";
}

// Groups results under building headers in the order the results are already
// sorted (A-Z by default, or by distance/rating when chosen).
export function groupByBuilding<
  T extends { bathroom: { building: string } }
>(results: T[]) {
  const byBuilding = new Map<string, T[]>();
  results.forEach((item) => {
    const building =
      item.bathroom.building || "Other locations";
    byBuilding.set(building, [
      ...(byBuilding.get(building) ?? []),
      item
    ]);
  });
  return [...byBuilding.entries()].map(([title, data]) => ({
    title,
    data
  }));
}

// Bathrooms without their own coordinates use their building-center pin, the
// same point the map shows.
export function distanceToBathroom(
  location: Coordinates | null,
  bathroom: Bathroom
) {
  const point = getBathroomMapLocation(bathroom);
  return location && point
    ? distanceBetween(location, point)
    : null;
}
