import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef
} from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View
} from "react-native";
import {
  WebView,
  type WebViewMessageEvent
} from "react-native-webview";
import type { Bathroom, Coordinates } from "../main/types";
import {
  getBathroomMapLocation,
  makeMapHtml,
  parseMapMessage,
  webMapFrameProps,
  MAP_PAGE_BASE_URL
} from "./mapPage";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

export { getBathroomMapLocation };

type Props = {
  bathrooms: Bathroom[];
  location: Coordinates | null;
  selectedBathroomId: string | null;
  routeCoordinates: Coordinates[] | null;
  onSelectBathroom: (bathroomId: string) => void;
  // Live navigation: the page is built once and then moved with updates, so it
  // doesn't reload (and flash) on every GPS fix.
  navigation?: {
    location: Coordinates;
    heading: number | null;
    follow: boolean;
    headingUp: boolean;
  } | null;
  onUserPan?: () => void;
  // Explore map framing: fit the search/filter matches, or center on the
  // user after they press the locate button (each press bumps recenter).
  fitToPins?: boolean;
  centerOnUser?: boolean;
  recenter?: number;
};

export function CampusMap({
  bathrooms,
  location,
  selectedBathroomId,
  routeCoordinates,
  onSelectBathroom,
  navigation = null,
  onUserPan,
  fitToPins = false,
  centerOnUser = false,
  recenter = 0
}: Props) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [mapError, setMapError] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const webViewRef = useRef<ComponentRef<
    typeof WebView
  > | null>(null);
  const navigating = navigation !== null;
  // While navigating, location changes go through live updates, not a rebuild.
  const pageLocation = navigating ? null : location;
  const html = useMemo(
    () =>
      makeMapHtml(
        bathrooms,
        pageLocation,
        selectedBathroomId,
        routeCoordinates,
        {
          navigation: navigating,
          dark: isDark,
          fitToPins: !navigating && fitToPins,
          centerOnUser: !navigating && centerOnUser,
          recenter
        }
      ),
    [
      bathrooms,
      pageLocation,
      selectedBathroomId,
      routeCoordinates,
      navigating,
      isDark,
      fitToPins,
      centerOnUser,
      recenter
    ]
  );
  const latestNavigation = useRef(navigation);
  latestNavigation.current = navigation;

  function sendNavigation() {
    const update = latestNavigation.current;
    if (!update) return;
    const message = JSON.stringify({
      type: "navigation",
      ...update
    });
    if (Platform.OS === "web")
      iframeRef.current?.contentWindow?.postMessage(
        message,
        "*"
      );
    else
      webViewRef.current?.injectJavaScript(
        `window.__ttNav && window.__ttNav(${message}); true;`
      );
  }

  useEffect(() => {
    sendNavigation();
  }, [
    navigation?.location.latitude,
    navigation?.location.longitude,
    navigation?.heading,
    navigation?.follow,
    navigation?.headingUp,
    html
  ]);

  // Web: the map page runs in an iframe and posts to this window. Only accept
  // messages from that iframe so other frames or extensions can't select pins.
  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    function handleWindowMessage(event: MessageEvent) {
      const frameWindow = iframeRef.current?.contentWindow;
      if (!frameWindow || event.source !== frameWindow) return;
      const message = parseMapMessage(event.data);
      if (message?.type === "select")
        onSelectBathroom(message.id);
      else if (message?.type === "error") setMapError(true);
      else if (message?.type === "userpan") onUserPan?.();
    }
    window.addEventListener("message", handleWindowMessage);
    return () =>
      window.removeEventListener(
        "message",
        handleWindowMessage
      );
  }, [onSelectBathroom, onUserPan]);

  const mapErrorCard = mapError ? (
    <View style={styles.mapError}>
      <Text style={styles.mapErrorTitle}>
        Map tiles could not be loaded
      </Text>
      <Text style={styles.mapErrorText}>
        Check your internet connection. Bathroom search and the
        list remain available.
      </Text>
    </View>
  ) : null;

  if (Platform.OS === "web") {
    return (
      <View style={styles.mapFrame}>
        <iframe
          ref={iframeRef}
          {...webMapFrameProps(html)}
          onLoad={sendNavigation}
        />
        {mapErrorCard}
      </View>
    );
  }

  function handleMessage(event: WebViewMessageEvent) {
    const message = parseMapMessage(event.nativeEvent.data);
    if (message?.type === "select")
      onSelectBathroom(message.id);
    else if (message?.type === "error") setMapError(true);
    else if (message?.type === "userpan") onUserPan?.();
  }

  return (
    <View style={styles.mapFrame}>
      <WebView
        ref={webViewRef}
        onLoadEnd={sendNavigation}
        source={{ html, baseUrl: MAP_PAGE_BASE_URL }}
        applicationNameForUserAgent="ToiletTracker/1.0 (Cal Poly campus restroom finder)"
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleMessage}
        startInLoadingState
        renderLoading={() => (
          <ActivityIndicator
            style={styles.loading}
            color={colors.blue}
          />
        )}
        style={styles.webView}
      />
      {mapErrorCard}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    mapFrame: {
      flex: 1,
      overflow: "hidden",
      backgroundColor: colors.mapBackground
    },
    webView: { flex: 1, backgroundColor: "transparent" },
    loading: {
      position: "absolute",
      alignSelf: "center",
      top: "48%",
      zIndex: 1
    },
    mapError: {
      position: "absolute",
      left: 18,
      right: 18,
      bottom: 52,
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.card
    },
    mapErrorTitle: {
      color: colors.label,
      fontSize: 13,
      fontWeight: "700"
    },
    mapErrorText: {
      color: colors.secondaryLabel,
      fontSize: 11,
      lineHeight: 16,
      marginTop: 4
    }
  });
