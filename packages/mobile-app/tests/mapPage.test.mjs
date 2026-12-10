import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getBathroomMapLocation,
  makeMapHtml,
  parseMapMessage
} from "../src/2d/mapPage.ts";

test("newly catalogued buildings resolve to approximate campus locations", () => {
  for (const building of [
    "Alan A. Erhart Agriculture Building (10)",
    "Agricultural Sciences Building (11)",
    "Crop Science Building (17)",
    "Dining Complex Building (19)",
    "English Building (22)",
    "Faculty Offices East Building (25)",
    "Mathematics and Science Building (38)",
    "Engineering South Building (40)",
    "Robert A. Mott Athletics Center (42)",
    "Science North Building (53)",
    "Engineering East Building (20)",
    "Center for Engineering Excellence (20A)",
    "University Union Building (65)"
  ]) {
    const location = getBathroomMapLocation({
      building,
      latitude: null,
      longitude: null
    });
    assert.ok(
      location,
      `Missing building-center location for ${building}`
    );
    assert.ok(
      location.latitude > 35.29 && location.latitude < 35.32
    );
    assert.ok(
      location.longitude > -120.68 &&
        location.longitude < -120.65
    );
  }
});

test("bathrooms without a known building location do not get invented map pins", () => {
  const html = makeMapHtml(
    [
      {
        id: "unmapped-room",
        name: "Unknown-location restroom",
        building: "Unknown campus building",
        latitude: null,
        longitude: null
      }
    ],
    null,
    null,
    null
  );
  assert.doesNotMatch(html, /unmapped-room/);
  assert.doesNotMatch(html, /Unknown-location restroom/);
});

test("parseMapMessage reads select messages from JSON strings and objects", () => {
  assert.deepEqual(
    parseMapMessage('{"type":"select","id":"b1"}'),
    { type: "select", id: "b1" }
  );
  assert.deepEqual(
    parseMapMessage({ type: "select", id: "b1" }),
    { type: "select", id: "b1" }
  );
});

test("parseMapMessage reads error messages", () => {
  assert.deepEqual(parseMapMessage('{"type":"error"}'), {
    type: "error"
  });
});

test("parseMapMessage ignores malformed or unknown messages", () => {
  for (const value of [
    "not json",
    "[]",
    null,
    { type: "select" },
    { type: "select", id: 5 },
    { type: "other" }
  ]) {
    assert.equal(
      parseMapMessage(value),
      null,
      `expected null for ${JSON.stringify(value)}`
    );
  }
});

test("map page posts through a bridge that works in a WebView or an iframe", () => {
  const html = makeMapHtml([], null, null, null);
  assert.match(html, /window\.parent\.postMessage/);
  assert.match(html, /window\.ReactNativeWebView/);
  const directCalls =
    html.match(/window\.ReactNativeWebView\.postMessage\(/g) ??
    [];
  assert.equal(
    directCalls.length,
    1,
    "only the bridge calls ReactNativeWebView.postMessage"
  );
});

test("map page escapes bathroom data that looks like closing script tags", () => {
  const html = makeMapHtml(
    [
      {
        id: "x",
        name: "</script><b>",
        building: "Business Building (3)",
        latitude: null,
        longitude: null
      }
    ],
    null,
    null,
    null
  );
  assert.ok(!html.includes("</script><b>"));
});

test("web map frame is not sandboxed, so OpenStreetMap tile requests carry a Referer", async () => {
  const { webMapFrameProps } =
    await import("../src/2d/mapPage.ts");
  const props = webMapFrameProps("<html></html>");
  assert.equal(props.srcDoc, "<html></html>");
  assert.equal(props.title, "Campus map");
  assert.equal(
    "sandbox" in props,
    false,
    "an opaque-origin sandbox sends no Referer and OSM blocks the tiles"
  );
  assert.equal(props.style.position, "absolute");
  assert.equal(props.style.inset, 0);
});

test("navigation map page loads leaflet-rotate and accepts live updates", () => {
  const html = makeMapHtml([], null, null, null, {
    navigation: true
  });
  assert.match(html, /leaflet-rotate@0\.6\.2/);
  assert.match(html, /window\.__ttNav\s*=/);
  assert.match(html, /setBearing/);
  assert.match(html, /userpan/);
});

test("the normal map page does not load the rotation add-on", () => {
  assert.doesNotMatch(
    makeMapHtml([], null, null, null),
    /leaflet-rotate/
  );
});

test("parseMapMessage reads userpan messages", () => {
  assert.deepEqual(parseMapMessage('{"type":"userpan"}'), {
    type: "userpan"
  });
});

test("in navigation the route line is drawn in the rotating pane so it turns with the map", () => {
  const html = makeMapHtml([], null, null, null, {
    navigation: true
  });
  assert.match(
    html,
    /createPane\('routePane',\s*navigation&&map\.getPane\('rotatePane'\)/
  );
});

test("the map page only re-bears and re-centers when the values change", () => {
  const html = makeMapHtml([], null, null, null, {
    navigation: true
  });
  assert.match(html, /lastBearing/);
  assert.match(html, /lastCenter/);
});

test("tiles come from the canonical OpenStreetMap address", () => {
  const html = makeMapHtml([], null, null, null);
  assert.match(
    html,
    /https:\/\/tile\.openstreetmap\.org\/\{z\}\/\{x\}\/\{y\}\.png/
  );
  assert.doesNotMatch(html, /\{s\}\.tile\.openstreetmap\.org/);
});

test("the phone map page has a web address so its tile requests carry a Referer", async () => {
  const { MAP_PAGE_BASE_URL } =
    await import("../src/2d/mapPage.ts");
  assert.match(
    MAP_PAGE_BASE_URL,
    /^https:\/\/toilet-tracker-cal-poly\.expo\.app\/$/
  );
});

test("dark mode darkens map tiles and the page background", () => {
  const dark = makeMapHtml([], null, null, null, {
    dark: true
  });
  assert.match(
    dark,
    /\.leaflet-tile-pane\{filter:invert\(1\) hue-rotate\(180deg\)/
  );
  assert.match(dark, /background:#1c1c1e/);
  const light = makeMapHtml([], null, null, null, {});
  assert.doesNotMatch(light, /invert\(1\)/);
});

test("hovering a pin shows its building name, as text, not 'Approximate building pin'", () => {
  const html = makeMapHtml(
    [
      {
        id: "x",
        name: "Room 1",
        building: "Business Building (3)",
        latitude: null,
        longitude: null
      }
    ],
    null,
    null,
    null
  );
  assert.ok(!html.includes("Approximate building pin"));
  assert.match(html, /title\.textContent=bathroom\.building;/);
});

const pin = (id, building) => ({
  id,
  name: "Room 1",
  building,
  latitude: null,
  longitude: null
});
const me = { latitude: 35.3, longitude: -120.66 };

test("while searching, the map fits the matching pins instead of centering on me", () => {
  const html = makeMapHtml(
    [
      pin("a", "Business Building (3)"),
      pin("b", "Engineering Building (13)")
    ],
    me,
    null,
    null,
    { fitToPins: true }
  );
  assert.match(html, /const fitToPins=true;/);
  assert.match(html, /const focus=null;/);
  assert.match(html, /map\.fitBounds\(points/);
});

test("a search with no matches shows campus, not my location", () => {
  const html = makeMapHtml([], me, null, null, {
    fitToPins: true
  });
  assert.match(html, /const focus=null;/);
});

test("without a search the map still opens on my location", () => {
  const html = makeMapHtml(
    [pin("a", "Business Building (3)")],
    me,
    null,
    null
  );
  assert.match(html, /const fitToPins=false;/);
  assert.ok(
    html.includes(`const focus=${JSON.stringify(me)};`)
  );
});

test("center on me wins over a search and a selected bathroom", () => {
  const html = makeMapHtml(
    [pin("a", "Business Building (3)")],
    me,
    "a",
    null,
    { fitToPins: true, centerOnUser: true, recenter: 2 }
  );
  assert.ok(
    html.includes(`const focus=${JSON.stringify(me)};`)
  );
  assert.match(html, /const fitToPins=false;/);
});

test("each center-on-me press changes the page so the map moves again", () => {
  const options = (recenter) => ({
    centerOnUser: true,
    recenter
  });
  const first = makeMapHtml([], me, null, null, options(1));
  const second = makeMapHtml([], me, null, null, options(2));
  assert.notEqual(first, second);
});

test("pins with an open maintenance issue are red and their hover lists the issue", () => {
  const html = makeMapHtml(
    [
      {
        ...pin("ok", "Business Building (3)"),
        openIssues: []
      },
      {
        ...pin("bad", "Engineering Building (13)"),
        openIssues: [
          {
            id: 1,
            category: "supplies",
            description: "Out of <b>towels</b>",
            status: "open",
            createdAt: "2026-12-06T18:00:00.000Z"
          }
        ]
      }
    ],
    null,
    null,
    null
  );
  assert.ok(
    html.includes(
      '"issues":["Supplies: Out of \\u003cb>towels\\u003c/b>"]'
    )
  );
  assert.ok(html.includes('"issues":[]'));
  assert.match(html, /\.toilet-pin\.issue\{background:#e5383b/);
  assert.match(html, /bathroom\.issues\.length\?' issue':''/);
  assert.match(html, /line\.textContent=text;/);
});

test("a selected pin with an open issue stays red (selection shown by a ring)", () => {
  const html = makeMapHtml([], null, null, null);
  const css = html.slice(
    html.indexOf("<style>"),
    html.indexOf("</style>")
  );
  const activeIssue = css.indexOf(
    ".toilet-pin.issue.active{background:#e5383b"
  );
  assert.ok(activeIssue > -1);
  // It must come after the plain .active rule so it wins.
  assert.ok(activeIssue > css.indexOf(".toilet-pin.active{"));
});

test("Kennedy Library and 1901 Marketplace have official building pins", () => {
  assert.deepEqual(
    getBathroomMapLocation({
      ...pin("k", "Robert E. Kennedy Library (35)"),
      latitude: null,
      longitude: null
    }),
    { latitude: 35.301804, longitude: -120.663796 }
  );
  assert.deepEqual(
    getBathroomMapLocation({
      ...pin("m", "1901 Marketplace (19)"),
      latitude: null,
      longitude: null
    }),
    { latitude: 35.299558, longitude: -120.65969 }
  );
});

test("in navigation the map stays out of a 3D context so the route paints over the tiles in WebKit", () => {
  const html = makeMapHtml(
    [],
    { latitude: 35.3, longitude: -120.66 },
    null,
    [
      { latitude: 35.3, longitude: -120.66 },
      { latitude: 35.301, longitude: -120.661 }
    ],
    { navigation: true }
  );
  // leaflet-rotate sets transform-style: preserve-3d inline on the map, rotate
  // and tile panes. In that context WebKit (every iPhone browser) orders layers
  // by depth and ignores z-index, so the tiles cover the route. A stylesheet
  // rule with !important beats those inline styles and keeps layering flat.
  assert.match(
    html,
    /\.leaflet-pane,\.leaflet-layer,\.leaflet-tile-container\{transform-style:flat!important\}/
  );
  assert.match(html, /routePane\.style\.zIndex=450/);
});

test("residence halls and other new supply locations have official building pins", () => {
  const at = (building) =>
    getBathroomMapLocation({
      ...pin("x", building),
      latitude: null,
      longitude: null
    });
  assert.deepEqual(at("Trinity Hall (105)"), {
    latitude: 35.30182,
    longitude: -120.657128
  });
  assert.deepEqual(at("Yosemite Hall (114)"), {
    latitude: 35.29772,
    longitude: -120.653679
  });
  assert.deepEqual(at("Mustang Business Park (480)"), {
    latitude: 35.236415,
    longitude: -120.630817
  });
  for (const building of [
    "University Housing (31)",
    "Santa Lucia Hall (106)",
    "Muir Hall (107)",
    "Sequoia Hall (108)",
    "Fremont Hall (109)",
    "Tenaya Hall (110)",
    "Sierra Madre Hall (113)",
    "Cerro San Luis (170G)",
    "Estrella (171E)",
    "yakʔitʸutʸu Hall & Welcome Center (172H)",
    "University Housing Depot (371B)"
  ])
    assert.ok(at(building), building);
});

test("the map page carries an opt-in diagnostic readout for the route line", () => {
  const html = makeMapHtml(
    [],
    { latitude: 35.3, longitude: -120.66 },
    null,
    [
      { latitude: 35.3, longitude: -120.66 },
      { latitude: 35.301, longitude: -120.661 }
    ],
    { navigation: true }
  );
  // Only shown when the app is opened with ?mapdebug in the address.
  assert.match(html, /mapdebug/);
  assert.match(html, /id='tt-debug'|id="tt-debug"/);
  // The page script must still parse: one bad escape stops the whole map.
  const script = html
    .split("<script>")[1]
    .split("</script>")[0];
  assert.doesNotThrow(() => new Function(script));
});

test("in navigation the page keeps nudging Safari to paint the route", () => {
  const route = [
    { latitude: 35.3, longitude: -120.66 },
    { latitude: 35.301, longitude: -120.661 }
  ];
  const nav = makeMapHtml(
    [],
    { latitude: 35.3, longitude: -120.66 },
    null,
    route,
    {
      navigation: true
    }
  );
  // Safari draws the route but leaves it off screen until layout is re-read;
  // ?mapdebug showed re-reading it every second makes the line appear.
  assert.match(nav, /function keepRouteVisible\(\)/);
  assert.match(nav, /setInterval\(keepRouteVisible,1000\)/);
  const browse = makeMapHtml([], null, null, route);
  assert.doesNotMatch(browse, /keepRouteVisible/);
});
