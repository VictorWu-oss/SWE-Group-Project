import type {
  Bathroom,
  FeatureKey,
  Busyness,
  CleanlinessRating,
  MaintenanceCategory,
  MaintenanceReport,
  MaintenanceReportStatus,
  Coordinates
} from "./types";
import { parseBathroom } from "./types";
import { resolveApiUrl } from "./apiUrl";
import {
  parseRouteSteps,
  type RouteStep
} from "../navigation/progress";
import { Platform } from "react-native";
import { parseReview, type Review } from "../rating/reviews";
import {
  parseMe,
  parseMyReview,
  type Me,
  type MyReview
} from "./account";
import {
  ApiError,
  apiHttpError,
  apiInvalidResponseError,
  apiTimeoutError,
  apiUnreachableError
} from "./apiErrors";
export { ApiError } from "./apiErrors";

export type WalkingRoute = {
  coordinates: Coordinates[];
  distanceMeters: number;
  durationSeconds: number;
  instructions: string[];
  steps: RouteStep[];
};

const API_URL = resolveApiUrl(
  Platform.OS,
  process.env.EXPO_PUBLIC_API_URL
);

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

async function request(
  path: string,
  options?: RequestInit
): Promise<unknown> {
  let response: Response;
  const endpoint = `${API_URL}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    response = await fetch(endpoint, {
      ...options,
      signal: options?.signal || controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options?.headers
      }
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      error.name === "AbortError"
    ) {
      throw apiTimeoutError(API_URL, endpoint);
    }
    const detail =
      error instanceof Error ? ` ${error.message}` : "";
    throw apiUnreachableError(API_URL, endpoint, detail);
  } finally {
    clearTimeout(timeout);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    if (response.ok) {
      throw apiInvalidResponseError(
        "Bathroom service returned an invalid response.",
        response.status
      );
    }
    body = null;
  }

  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === "string"
        ? body.error
        : `Bathroom service request failed (${response.status}).`;
    throw apiHttpError(message, response.status, endpoint);
  }

  return body;
}

function responseField(body: unknown, field: string): unknown {
  if (!isRecord(body) || !(field in body)) {
    throw apiInvalidResponseError(
      "Bathroom service returned an invalid response."
    );
  }
  return body[field];
}

function parseWalkingRoute(value: unknown): WalkingRoute {
  if (
    !isRecord(value) ||
    !Array.isArray(value.coordinates) ||
    !value.coordinates.every(
      (coordinate) =>
        isRecord(coordinate) &&
        typeof coordinate.latitude === "number" &&
        typeof coordinate.longitude === "number"
    ) ||
    typeof value.distanceMeters !== "number" ||
    typeof value.durationSeconds !== "number" ||
    !Array.isArray(value.instructions) ||
    !value.instructions.every(
      (instruction) => typeof instruction === "string"
    )
  ) {
    throw apiInvalidResponseError(
      "Route service returned an invalid walking route."
    );
  }
  return {
    ...(value as Omit<WalkingRoute, "steps">),
    steps: parseRouteSteps(value.steps)
  };
}

export async function fetchWalkingRoute(
  origin: Coordinates,
  destination: Coordinates
): Promise<WalkingRoute> {
  const body = await request("/routes/walking", {
    method: "POST",
    body: JSON.stringify({ origin, destination })
  });
  return parseWalkingRoute(responseField(body, "route"));
}

export async function fetchBathrooms(
  installationId: string,
  search = ""
): Promise<Bathroom[]> {
  const query = new URLSearchParams({ installationId });
  if (search.trim()) query.set("search", search.trim());
  const body = await request(`/bathrooms?${query.toString()}`);
  const value = responseField(body, "bathrooms");
  if (!Array.isArray(value)) {
    throw apiInvalidResponseError(
      "Bathroom service returned an invalid bathroom list."
    );
  }
  return value.map(parseBathroom);
}

export async function fetchBathroom(
  bathroomId: string,
  installationId: string
): Promise<Bathroom> {
  const query = new URLSearchParams({ installationId });
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}?${query.toString()}`
  );
  return parseBathroom(responseField(body, "bathroom"));
}

export type ReviewExtras = {
  comment?: string | null;
  anonymous?: boolean;
};

export async function submitBathroomReview(
  bathroomId: string,
  installationId: string,
  cleanliness: CleanlinessRating,
  busyness: Busyness,
  accessToken: string,
  { comment = null, anonymous = false }: ReviewExtras = {}
): Promise<Bathroom> {
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/reviews`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        installationId,
        cleanliness,
        busyness,
        comment,
        anonymous
      })
    }
  );
  return parseBathroom(responseField(body, "bathroom"));
}

// Public list, newest first. Sending the token (if signed in) lets the server
// mark which reviews are yours.
export async function fetchReviews(
  bathroomId: string,
  accessToken: string | null
): Promise<Review[]> {
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/reviews`,
    accessToken
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : undefined
  );
  const reviews = responseField(body, "reviews");
  if (!Array.isArray(reviews)) {
    throw apiInvalidResponseError(
      "Bathroom service returned an invalid review list."
    );
  }
  try {
    return reviews.map(parseReview);
  } catch (error) {
    throw apiInvalidResponseError(
      error instanceof Error ? error.message : "Invalid review."
    );
  }
}

function reviewPath(
  bathroomId: string,
  reviewId: number,
  installationId: string
) {
  return `/bathrooms/${encodeURIComponent(bathroomId)}/reviews/${reviewId}?installationId=${encodeURIComponent(installationId)}`;
}

export async function updateReview(
  bathroomId: string,
  reviewId: number,
  installationId: string,
  accessToken: string,
  change: {
    cleanliness: CleanlinessRating;
    busyness: Busyness;
    comment: string | null;
    anonymous: boolean;
  }
): Promise<Bathroom> {
  const body = await request(
    reviewPath(bathroomId, reviewId, installationId),
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(change)
    }
  );
  return parseBathroom(responseField(body, "bathroom"));
}

export async function deleteReview(
  bathroomId: string,
  reviewId: number,
  installationId: string,
  accessToken: string
): Promise<Bathroom> {
  const body = await request(
    reviewPath(bathroomId, reviewId, installationId),
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );
  return parseBathroom(responseField(body, "bathroom"));
}

function parseAccessToken(value: unknown): string {
  const token = responseField(value, "token");
  if (typeof token !== "string" || !token) {
    throw apiInvalidResponseError(
      "Bathroom service returned an invalid sign-in response."
    );
  }
  return token;
}

export async function signIn(
  username: string,
  password: string
): Promise<string> {
  const body = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });
  return parseAccessToken(body);
}

export async function signUp(
  username: string,
  password: string
): Promise<string> {
  const body = await request("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });
  return parseAccessToken(body);
}

function parseMaintenanceReport(
  value: unknown
): MaintenanceReport {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    !Number.isInteger(value.id) ||
    typeof value.bathroomId !== "string" ||
    typeof value.category !== "string" ||
    ![
      "cleanliness",
      "supplies",
      "fixture",
      "accessibility",
      "safety",
      "other"
    ].includes(value.category) ||
    typeof value.description !== "string" ||
    typeof value.status !== "string" ||
    !["open", "in_progress", "resolved", "dismissed"].includes(
      value.status
    ) ||
    typeof value.createdAt !== "string" ||
    Number.isNaN(Date.parse(value.createdAt)) ||
    typeof value.updatedAt !== "string" ||
    Number.isNaN(Date.parse(value.updatedAt))
  ) {
    throw apiInvalidResponseError(
      "Bathroom service returned an invalid maintenance report."
    );
  }
  return {
    id: value.id,
    bathroomId: value.bathroomId,
    category: value.category as MaintenanceCategory,
    description: value.description,
    status: value.status as MaintenanceReportStatus,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    resolvedAt:
      typeof value.resolvedAt === "string"
        ? value.resolvedAt
        : null,
    resolvedBy:
      typeof value.resolvedBy === "string"
        ? value.resolvedBy
        : null,
    canDelete: value.canDelete === true,
    ...(typeof value.bathroomName === "string"
      ? { bathroomName: value.bathroomName }
      : {})
  };
}

const authHeaders = (accessToken: string | null | undefined) =>
  accessToken
    ? { headers: { Authorization: `Bearer ${accessToken}` } }
    : {};

export async function fetchMaintenanceReports(
  bathroomId: string,
  accessToken: string | null = null
): Promise<MaintenanceReport[]> {
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/maintenance-reports`,
    authHeaders(accessToken)
  );
  const reports = responseField(body, "reports");
  if (!Array.isArray(reports)) {
    throw apiInvalidResponseError(
      "Bathroom service returned an invalid maintenance report list."
    );
  }
  return reports.map(parseMaintenanceReport);
}

export async function submitMaintenanceReport(
  bathroomId: string,
  installationId: string,
  category: MaintenanceCategory,
  description: string,
  accessToken: string | null = null
): Promise<MaintenanceReport> {
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/maintenance-reports`,
    {
      ...authHeaders(accessToken),
      method: "POST",
      body: JSON.stringify({
        installationId,
        category,
        description
      })
    }
  );
  return parseMaintenanceReport(responseField(body, "report"));
}

export async function resolveMaintenanceReport(
  bathroomId: string,
  reportId: number,
  accessToken: string
): Promise<MaintenanceReport> {
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/maintenance-reports/${reportId}/resolve`,
    { ...authHeaders(accessToken), method: "POST" }
  );
  return parseMaintenanceReport(responseField(body, "report"));
}

export async function deleteMaintenanceReport(
  bathroomId: string,
  reportId: number,
  accessToken: string
): Promise<void> {
  await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/maintenance-reports/${reportId}`,
    { ...authHeaders(accessToken), method: "DELETE" }
  );
}

export async function fetchMe(
  accessToken: string
): Promise<Me> {
  return parseMe(
    await request("/auth/me", authHeaders(accessToken))
  );
}

export async function fetchMyReviews(
  accessToken: string
): Promise<MyReview[]> {
  const reviews = responseField(
    await request("/me/reviews", authHeaders(accessToken)),
    "reviews"
  );
  if (!Array.isArray(reviews))
    throw apiInvalidResponseError("Invalid review list.");
  return reviews.map(parseMyReview);
}

export async function fetchMyReports(
  accessToken: string
): Promise<MaintenanceReport[]> {
  const reports = responseField(
    await request("/me/reports", authHeaders(accessToken)),
    "reports"
  );
  if (!Array.isArray(reports))
    throw apiInvalidResponseError("Invalid report list.");
  return reports.map(parseMaintenanceReport);
}

export async function deleteAccount(
  accessToken: string,
  username: string,
  password: string
): Promise<void> {
  await request("/auth/account", {
    ...authHeaders(accessToken),
    method: "DELETE",
    body: JSON.stringify({ username, password })
  });
}

function parseFavorites(body: unknown): string[] {
  const favorites = responseField(body, "favorites");
  if (
    !Array.isArray(favorites) ||
    !favorites.every((id) => typeof id === "string")
  )
    throw apiInvalidResponseError("Invalid favorites list.");
  return favorites;
}

export async function fetchFavorites(
  accessToken: string
): Promise<string[]> {
  return parseFavorites(
    await request("/me/favorites", authHeaders(accessToken))
  );
}

// Star or un-star a bathroom; returns the account's updated favorites.
export async function setFavorite(
  bathroomId: string,
  favorite: boolean,
  accessToken: string
): Promise<string[]> {
  return parseFavorites(
    await request(
      `/me/favorites/${encodeURIComponent(bathroomId)}`,
      {
        ...authHeaders(accessToken),
        method: favorite ? "PUT" : "DELETE"
      }
    )
  );
}

// The signed-in user's own amenity/accessibility answers for a bathroom.
export type FeatureAnswers = Partial<
  Record<FeatureKey, boolean>
>;

function parseFeatureAnswers(body: unknown): FeatureAnswers {
  const mine = responseField(body, "mine");
  if (
    typeof mine !== "object" ||
    mine === null ||
    Array.isArray(mine)
  )
    throw new Error(
      "Feature report service returned invalid answers."
    );
  const answers: FeatureAnswers = {};
  for (const [key, value] of Object.entries(mine)) {
    if (typeof value !== "boolean")
      throw new Error(
        "Feature report service returned invalid answers."
      );
    answers[key as FeatureKey] = value;
  }
  return answers;
}

export async function fetchMyFeatureReports(
  bathroomId: string,
  accessToken: string
): Promise<FeatureAnswers> {
  return parseFeatureAnswers(
    await request(
      `/bathrooms/${encodeURIComponent(bathroomId)}/feature-reports`,
      authHeaders(accessToken)
    )
  );
}

// changes: true = has it, false = doesn't, null = clear my answer.
export async function saveFeatureReports(
  bathroomId: string,
  installationId: string,
  changes: Partial<Record<FeatureKey, boolean | null>>,
  accessToken: string
): Promise<{ bathroom: Bathroom; mine: FeatureAnswers }> {
  const query = new URLSearchParams({ installationId });
  const body = await request(
    `/bathrooms/${encodeURIComponent(bathroomId)}/feature-reports?${query.toString()}`,
    {
      ...authHeaders(accessToken),
      method: "PUT",
      body: JSON.stringify({ features: changes })
    }
  );
  return {
    bathroom: parseBathroom(responseField(body, "bathroom")),
    mine: parseFeatureAnswers(body)
  };
}
