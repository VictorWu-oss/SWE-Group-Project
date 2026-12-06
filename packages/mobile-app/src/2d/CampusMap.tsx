import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { Bathroom, Coordinates } from '../main/types';
import { getBathroomMapLocation, makeMapHtml, parseMapMessage } from './mapPage';

export { getBathroomMapLocation };

type Props = {
  bathrooms: Bathroom[];
  location: Coordinates | null;
  selectedBathroomId: string | null;
  routeCoordinates: Coordinates[] | null;
  onSelectBathroom: (bathroomId: string) => void;
};

export function CampusMap({
  bathrooms, location, selectedBathroomId, routeCoordinates, onSelectBathroom,
}: Props) {
  const [mapError, setMapError] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const html = useMemo(
    () => makeMapHtml(bathrooms, location, selectedBathroomId, routeCoordinates),
    [bathrooms, location, selectedBathroomId, routeCoordinates],
  );

  // Web: the map page runs in an iframe and posts to this window. Only accept
  // messages from that iframe so other frames or extensions can't select pins.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    function handleWindowMessage(event: MessageEvent) {
      const frameWindow = iframeRef.current?.contentWindow;
      if (!frameWindow || event.source !== frameWindow) return;
      const message = parseMapMessage(event.data);
      if (message?.type === 'select') onSelectBathroom(message.id);
      else if (message?.type === 'error') setMapError(true);
    }
    window.addEventListener('message', handleWindowMessage);
    return () => window.removeEventListener('message', handleWindowMessage);
  }, [onSelectBathroom]);

  const mapErrorCard = mapError ? (
    <View style={styles.mapError}>
      <Text style={styles.mapErrorTitle}>Map tiles could not be loaded</Text>
      <Text style={styles.mapErrorText}>
        Check your internet connection. Bathroom search and the list remain available.
      </Text>
    </View>
  ) : null;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.mapFrame}>
        <iframe
          ref={iframeRef}
          srcDoc={html}
          title="Campus map"
          style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
        />
        {mapErrorCard}
      </View>
    );
  }

  function handleMessage(event: WebViewMessageEvent) {
    const message = parseMapMessage(event.nativeEvent.data);
    if (message?.type === 'select') onSelectBathroom(message.id);
    else if (message?.type === 'error') setMapError(true);
  }

  return (
    <View style={styles.mapFrame}>
      <WebView
        source={{ html }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleMessage}
        startInLoadingState
        renderLoading={() => <ActivityIndicator style={styles.loading} color="#3478F6" />}
        style={styles.webView}
      />
      {mapErrorCard}
    </View>
  );
}

const styles = StyleSheet.create({
  mapFrame: { flex: 1, overflow: 'hidden', backgroundColor: '#E8EDF2' },
  webView: { flex: 1, backgroundColor: 'transparent' },
  loading: { position: 'absolute', alignSelf: 'center', top: '48%', zIndex: 1 },
  mapError: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 52,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  mapErrorTitle: { color: '#253143', fontSize: 13, fontWeight: '700' },
  mapErrorText: { color: '#667085', fontSize: 11, lineHeight: 16, marginTop: 4 },
});
