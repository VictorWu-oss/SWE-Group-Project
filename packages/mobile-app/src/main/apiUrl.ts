const LOCAL_API_URL = "http://localhost:3000/api";

// Picks the API base URL. EXPO_PUBLIC_API_URL wins on every platform so a
// hosted web build talks to the hosted API; localhost is the dev fallback.
export function resolveApiUrl(
  _platform: string,
  configuredUrl: string | undefined
): string {
  return (configuredUrl || LOCAL_API_URL).replace(/\/$/, "");
}
