# Web campus map: design

**Date:** 2026-12-05 · **Status:** approved by Victor in chat

## Intent
The published web version (https://toilet-tracker-cal-poly.expo.app) shows a
"map is available in the iOS and Android app" note instead of the campus map.
Anyone opening the shared web link should get the same map as the phone app.

## Goals
- Same Leaflet/OpenStreetMap map on web: bathroom pins, selected pin, user
  location dot, walking-route line.
- Tapping a pin on web opens that bathroom, as on the phone.
- Map load errors on web show the existing "Map tiles could not be loaded" card.
- Both map users get it: discovery screen and bathroom-details route view.

## Non-goals / anti-goals
- No change to the native (iOS/Android) map behaviour.
- No second map implementation to keep in sync (no react-leaflet).
- No new npm dependencies.

## Approaches
1. **Embed the existing map page in an iframe on web (chosen).** `makeMapHtml`
   already produces a self-contained page; a browser can render it via
   `<iframe srcDoc>`. Pin taps post a message to the parent window.
   One map, no new dependencies.
2. react-leaflet on web: native-feeling DOM map, but duplicates pin/route
   drawing and adds dependencies. Rejected.
3. Keep the web fallback: rejected, it is what the user asked to change.

## Design
- The map page posts messages through a small bridge that uses
  `window.ReactNativeWebView.postMessage` when present, otherwise
  `window.parent.postMessage`.
- Message parsing moves out of the component into a pure, tested function
  (`parseMapMessage`) used by both the native `onMessage` handler and the
  web `message` listener.
- On web, `CampusMap` renders an `iframe` with `srcDoc={html}` and listens for
  `message` events whose `source` is that iframe's window; it ignores others.
- The web fallback note is removed.

## Left to the builder
Styling of the iframe (fill the existing map frame, no border) and the
loading indicator on web.
