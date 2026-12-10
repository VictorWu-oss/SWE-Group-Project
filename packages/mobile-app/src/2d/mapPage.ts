// Builds the self-contained Leaflet page shown inside the native WebView and,
// on web, inside an iframe. Free of React Native imports so Node tests can load it.
import type { Bathroom, Coordinates } from "../main/types";
import { issueLines } from "../main/issues.ts";

type BuildingLocation = { latitude: number; longitude: number };

// Building-center coordinates identify buildings, not indoor restrooms.
// Most are from Cal Poly Facilities' public Building Footprints layer; the
// OpenStreetMap-sourced additions below are attributed in docs/campus-data.md.
const BUILDING_LOCATIONS: Record<string, BuildingLocation> = {
  "Alan A. Erhart Agriculture Building (10)": {
    latitude: 35.30205,
    longitude: -120.66141
  },
  "Agricultural Sciences Building (11)": {
    latitude: 35.30289,
    longitude: -120.66285
  },
  "Crop Science Building (17)": {
    latitude: 35.30265,
    longitude: -120.66847
  },
  "Dining Complex Building (19)": {
    latitude: 35.29956,
    longitude: -120.65967
  },
  "English Building (22)": {
    latitude: 35.3023,
    longitude: -120.66097
  },
  "Faculty Offices East Building (25)": {
    latitude: 35.30111,
    longitude: -120.65934
  },
  "Mathematics and Science Building (38)": {
    latitude: 35.30154,
    longitude: -120.66221
  },
  "Engineering South Building (40)": {
    latitude: 35.29934,
    longitude: -120.66087
  },
  "Robert A. Mott Athletics Center (42)": {
    latitude: 35.29886,
    longitude: -120.65855
  },
  "Science North Building (53)": {
    latitude: 35.30204,
    longitude: -120.65986
  },
  "Administration Building (1)": {
    latitude: 35.301015,
    longitude: -120.658555
  },
  "Cotchett Education Building (2)": {
    latitude: 35.300244,
    longitude: -120.664487
  },
  "Business Building (3)": {
    latitude: 35.299962,
    longitude: -120.664883
  },
  "Research Development Center Building (4)": {
    latitude: 35.305368,
    longitude: -120.664921
  },
  "Aero Hangar Building (4A)": {
    latitude: 35.305599,
    longitude: -120.664683
  },
  "Architecture & Environmental Design Building (5)": {
    latitude: 35.30078,
    longitude: -120.664354
  },
  "Advanced Technology Laboratories Building (7)": {
    latitude: 35.3022,
    longitude: -120.665088
  },
  "Bioresource & Ag Engineering Shop Building (8A)": {
    latitude: 35.303469,
    longitude: -120.662292
  },
  "Farm Shop Building (9)": {
    latitude: 35.304399,
    longitude: -120.66231
  },
  "Engineering Building (13)": {
    latitude: 35.301532,
    longitude: -120.665193
  },
  "Frank E. Pilling Building (14)": {
    latitude: 35.300088,
    longitude: -120.66217
  },
  "Beef Unit Building (16)": {
    latitude: 35.307229,
    longitude: -120.663335
  },
  "Dairy Science Building (18)": {
    latitude: 35.307175,
    longitude: -120.672586
  },
  "Engineering East Building (20)": {
    latitude: 35.300332,
    longitude: -120.661529
  },
  "Center for Engineering Excellence (20A)": {
    latitude: 35.300122,
    longitude: -120.661542
  },
  "Engineering West Building (21)": {
    latitude: 35.299958,
    longitude: -120.663232
  },
  "Food Processing Building (24)": {
    latitude: 35.303574,
    longitude: -120.662979
  },
  "Graphic Arts Building (26)": {
    latitude: 35.29929,
    longitude: -120.661735
  },
  "Health Center Building (27)": {
    latitude: 35.297912,
    longitude: -120.661215
  },
  "Clyde P. Fisher Science Hall (33)": {
    latitude: 35.302179,
    longitude: -120.659301
  },
  "Walter F. Dexter Building (34)": {
    latitude: 35.301111,
    longitude: -120.66348
  },
  "Grant M. Brown Engineering Building (41A)": {
    latitude: 35.302511,
    longitude: -120.666265
  },
  "Recreation Center Building (43)": {
    latitude: 35.298253,
    longitude: -120.659788
  },
  "Kinesiology Building (43A)": {
    latitude: 35.298828,
    longitude: -120.659816
  },
  "H.P. Davidson Music Center (45)": {
    latitude: 35.299337,
    longitude: -120.657953
  },
  "Old Natatorium Building (46)": {
    latitude: 35.299094,
    longitude: -120.664193
  },
  "Faculty Offices North Building (47)": {
    latitude: 35.302311,
    longitude: -120.659717
  },
  "Environmental Horticultural Science Building (48Q)": {
    latitude: 35.30868,
    longitude: -120.662476
  },
  "Mt. Bishop Warehouse Building (50J)": {
    latitude: 35.3045,
    longitude: -120.671468
  },
  "Rose Float Lab Building (50L)": {
    latitude: 35.304011,
    longitude: -120.671127
  },
  "Christopher Cohan Performing Arts Center (6)": {
    latitude: 35.299419,
    longitude: -120.657356
  },
  "Mustang Commons Building (15)": {
    latitude: 35.303156,
    longitude: -120.660302
  },
  "Crop Science Lab Building (17J)": {
    latitude: 35.30241,
    longitude: -120.668819
  },
  "University Police Building (36)": {
    latitude: 35.303905,
    longitude: -120.661666
  },
  "Alex and Faye Spanos Theatre (44)": {
    latitude: 35.29975,
    longitude: -120.657781
  },
  "Environmental Horticultural Science Building (48)": {
    latitude: 35.309284,
    longitude: -120.663122
  },
  "Alex G. Spanos Stadium (61)": {
    latitude: 35.298289,
    longitude: -120.665608
  },
  "Fleet Services Building (71)": {
    latitude: 35.304056,
    longitude: -120.658697
  },
  "Sports Complex Restroom (162D)": {
    latitude: 35.308116,
    longitude: -120.668252
  },
  "Science Building (52)": {
    latitude: 35.300499,
    longitude: -120.659962
  },
  "Swine Unit Building (56)": {
    latitude: 35.311997,
    longitude: -120.672858
  },
  "Veterinary Hospital Building (57)": {
    latitude: 35.305914,
    longitude: -120.670334
  },
  "Crandall Gymnasium Building (60)": {
    latitude: 35.299518,
    longitude: -120.664135
  },
  "Robert E. Kennedy Library (35)": {
    latitude: 35.301804,
    longitude: -120.663796
  },
  "University Housing (31)": {
    latitude: 35.301976,
    longitude: -120.657531
  },
  "Trinity Hall (105)": {
    latitude: 35.30182,
    longitude: -120.657128
  },
  "Santa Lucia Hall (106)": {
    latitude: 35.301584,
    longitude: -120.657713
  },
  "Muir Hall (107)": {
    latitude: 35.300907,
    longitude: -120.656715
  },
  "Sequoia Hall (108)": {
    latitude: 35.300691,
    longitude: -120.65737
  },
  "Fremont Hall (109)": {
    latitude: 35.300277,
    longitude: -120.655808
  },
  "Tenaya Hall (110)": {
    latitude: 35.300007,
    longitude: -120.656491
  },
  "Sierra Madre Hall (113)": {
    latitude: 35.298771,
    longitude: -120.654928
  },
  "Yosemite Hall (114)": {
    latitude: 35.29772,
    longitude: -120.653679
  },
  "Cerro San Luis (170G)": {
    latitude: 35.30405,
    longitude: -120.657252
  },
  "Estrella (171E)": {
    latitude: 35.308838,
    longitude: -120.658835
  },
  "yakʔitʸutʸu Hall & Welcome Center (172H)": {
    latitude: 35.297376,
    longitude: -120.655425
  },
  "University Housing Depot (371B)": {
    latitude: 35.309401,
    longitude: -120.660712
  },
  "Mustang Business Park (480)": {
    latitude: 35.236415,
    longitude: -120.630817
  },
  "1901 Marketplace (19)": {
    latitude: 35.299558,
    longitude: -120.65969
  },
  "University Union Building (65)": {
    latitude: 35.300053,
    longitude: -120.659212
  },
  "Facilities Building (70)": {
    latitude: 35.30388,
    longitude: -120.659621
  },
  "Plant Conservatory Building (72)": {
    latitude: 35.304809,
    longitude: -120.658888
  },
  "Eucalyptus House Building (73)": {
    latitude: 35.30482,
    longitude: -120.660581
  },
  "EHS - New Library Service Building (80)": {
    latitude: 35.303561,
    longitude: -120.660779
  },
  "Corporation Warehouse Building (82)": {
    latitude: 35.305232,
    longitude: -120.67091
  },
  "Chase Hall Building (115)": {
    latitude: 35.297914,
    longitude: -120.663742
  },
  "Jespersen Hall Building (116)": {
    latitude: 35.297755,
    longitude: -120.664452
  },
  "Student Services Building (124)": {
    latitude: 35.298542,
    longitude: -120.663984
  },
  "Animal Nutrition Center Building (154)": {
    latitude: 35.311907,
    longitude: -120.67818
  },
  "E. & J. Gallo Building (156)": {
    latitude: 35.303793,
    longitude: -120.669485
  },
  "Lohr Family Winery Building (157)": {
    latitude: 35.303413,
    longitude: -120.669155
  },
  "Aliso Building (171A)": {
    latitude: 35.30681,
    longitude: -120.659173
  },
  "Inyo Building (171I)": {
    latitude: 35.307536,
    longitude: -120.658643
  },
  "Warren J. Baker Center for Science and Mathematics Building (180)":
    { latitude: 35.301281, longitude: -120.660547 },
  "William and Linda Frost Center for Research and Innovation Building (181)":
    { latitude: 35.301859, longitude: -120.660686 },
  "Construction Innovations Center (186)": {
    latitude: 35.299238,
    longitude: -120.662722
  },
  "Engineering IV Building (192)": {
    latitude: 35.302897,
    longitude: -120.664848
  },
  "Engineering IV Building (197)": {
    latitude: 35.302508,
    longitude: -120.664193
  }
};

export function getBathroomMapLocation(
  bathroom: Bathroom
): BuildingLocation | null {
  if (
    typeof bathroom.latitude === "number" &&
    typeof bathroom.longitude === "number"
  ) {
    return {
      latitude: bathroom.latitude,
      longitude: bathroom.longitude
    };
  }
  return BUILDING_LOCATIONS[bathroom.building] ?? null;
}

function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function makeMapHtml(
  bathrooms: Bathroom[],
  location: Coordinates | null,
  selectedId: string | null,
  routeCoordinates: Coordinates[] | null,
  options: {
    navigation?: boolean;
    dark?: boolean;
    // Searching or filtering: frame the matching pins, not the user.
    fitToPins?: boolean;
    // The user pressed "center on me"; recenter counts presses so each press
    // produces a new page (and moves the map) even if nothing else changed.
    centerOnUser?: boolean;
    recenter?: number;
  } = {}
) {
  const navigation = options.navigation === true;
  // leaflet-rotate (navigation only) puts the panes in a preserve-3d context,
  // where WebKit - every iPhone browser - orders layers by depth and ignores
  // z-index, hiding the route under the tiles. We never tilt the map, so the
  // page forces flat layering and z-index works everywhere.
  const centerOnUser =
    options.centerOnUser === true && location !== null;
  const fitToPins =
    options.fitToPins === true &&
    !centerOnUser &&
    selectedId === null;
  // Dark mode: invert the OpenStreetMap tiles (pins and controls keep their
  // colors) so the map matches the dark sheet, like Apple Maps at night.
  const darkCss = options.dark
    ? "html,body,#map{background:#1c1c1e} .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)}"
    : "";
  // Directory entries represent rooms, while map pins represent their building centroid.
  const mapBathrooms = bathrooms.flatMap((bathroom) => {
    const buildingLocation = getBathroomMapLocation(bathroom);
    if (!buildingLocation) return [];
    return [
      {
        ...bathroom,
        mapLatitude: buildingLocation.latitude,
        mapLongitude: buildingLocation.longitude,
        approximatePin:
          bathroom.latitude === null ||
          bathroom.longitude === null,
        issues: issueLines(bathroom.openIssues ?? [])
      }
    ];
  });
  // Pins with an open issue are drawn last so the red ones sit on top.
  mapBathrooms.sort(
    (first, second) =>
      Number(first.issues.length > 0) -
      Number(second.issues.length > 0)
  );
  const bathroomJson = safeJson(mapBathrooms);
  const locationJson = safeJson(location);
  const selectedJson = safeJson(selectedId);
  const routeJson = safeJson(routeCoordinates);
  const selectedBathroom = mapBathrooms.find(
    (bathroom) => bathroom.id === selectedId
  );
  const focus = centerOnUser
    ? location
    : selectedBathroom
      ? {
          latitude: selectedBathroom.mapLatitude,
          longitude: selectedBathroom.mapLongitude
        }
      : fitToPins
        ? null
        : location;
  const focusJson = safeJson(focus);

  return `<!DOCTYPE html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
html,body,#map{height:100%;width:100%;margin:0;background:#e8edf2} .leaflet-container{font-family:-apple-system,BlinkMacSystemFont,sans-serif}
.toilet-pin{width:34px;height:34px;border:2px solid #fff;border-radius:50%;background:#00b884;box-shadow:0 2px 8px #192a3a35;display:grid;place-items:center;color:#fff;font-size:19px;font-weight:700}
.toilet-pin.issue{background:#e5383b} .toilet-pin.active{background:#3478f6;transform:scale(1.12)} .toilet-pin.issue.active{background:#e5383b;box-shadow:0 0 0 3px #3478f6,0 2px 8px #192a3a35}
.tip-issue{color:#b42318;font-weight:700;margin-top:4px} .tip-line{color:#b42318;max-width:220px;white-space:normal} .me-pin{width:19px;height:19px;border:4px solid #fff;border-radius:50%;background:#3478f6;box-shadow:0 1px 8px #1f4e9d80}
.leaflet-control-attribution{font-size:8px!important} .leaflet-bottom{bottom:4px}
${darkCss}
${navigation ? ".leaflet-pane,.leaflet-layer,.leaflet-tile-container{transform-style:flat!important}" : ""}
.nav-me{position:relative;width:26px;height:26px} .nav-me .dot{position:absolute;left:4px;top:4px;width:18px;height:18px;border:3px solid #fff;border-radius:50%;background:#3478f6;box-shadow:0 1px 8px #1f4e9d80;box-sizing:border-box}
.nav-me .cone{position:absolute;left:-17px;top:-30px;width:60px;height:60px;transform-origin:30px 43px;background:radial-gradient(circle at 50% 72%,#3478f6aa 0,#3478f600 70%);clip-path:polygon(50% 72%,18% 0,82% 0);display:none}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
${navigation ? '<script src="https://unpkg.com/leaflet-rotate@0.6.2/dist/leaflet-rotate.js"></script>' : ""}
<script>
const bathrooms=${bathroomJson}; const userLocation=${locationJson}; const selectedId=${selectedJson};
const routeCoordinates=${routeJson};
const focus=${focusJson}; const fitToPins=${fitToPins ? "true" : "false"}; const recenter=${safeJson(options.recenter ?? 0)}; const defaultCenter=[35.3003,-120.6625];
const center=focus?[focus.latitude,focus.longitude]:defaultCenter;
function post(message){const data=JSON.stringify(message);if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(data);}else if(window.parent&&window.parent!==window){window.parent.postMessage(data,'*');}}
window.onerror=()=>post({type:'error'});
const navigation=${navigation ? "true" : "false"};
const map=L.map('map',navigation?{zoomControl:false,attributionControl:true,rotate:true,rotateControl:false,touchRotate:false,bearing:0}:{zoomControl:false,attributionControl:true}).setView(center,navigation?18:(selectedId?18:16));
map.on('dragstart',()=>post({type:'userpan'}));
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
L.control.zoom({position:'bottomright'}).addTo(map);
// In navigation the route must live in the rotation add-on's rotating pane, or it
// stays unrotated when the map turns heading-up.
const routePane=map.createPane('routePane',navigation&&map.getPane('rotatePane')?map.getPane('rotatePane'):undefined);
routePane.style.zIndex=450;
bathrooms.forEach((bathroom)=>{
  const active=bathroom.id===selectedId;
  const icon=L.divIcon({className:'',html:'<div class="toilet-pin'+(bathroom.issues.length?' issue':'')+(active?' active':'')+'">&#128701;</div>',iconSize:[38,38],iconAnchor:[19,19]});
  const marker=L.marker([bathroom.mapLatitude,bathroom.mapLongitude],{icon}).addTo(map);
  // Hover label: the building name, set as text so names are never read as HTML.
  const tip=document.createElement('div');const title=document.createElement('div');title.textContent=bathroom.building;tip.appendChild(title);
  if(bathroom.issues.length){const head=document.createElement('div');head.className='tip-issue';head.textContent=bathroom.issues.length>1?'Maintenance issues':'Maintenance issue';tip.appendChild(head);
    bathroom.issues.forEach((text)=>{const line=document.createElement('div');line.className='tip-line';line.textContent=text;tip.appendChild(line);});}
  marker.bindTooltip(tip,{direction:'top'});
  marker.on('click',()=>post({type:'select',id:bathroom.id}));
});
if(fitToPins&&bathrooms.length>0){
  const points=bathrooms.map((bathroom)=>[bathroom.mapLatitude,bathroom.mapLongitude]);
  map.fitBounds(points,{paddingTopLeft:[40,90],paddingBottomRight:[40,40],maxZoom:18});
}
if(userLocation&&!navigation){L.marker([userLocation.latitude,userLocation.longitude],{icon:L.divIcon({className:'',html:'<div class="me-pin"></div>',iconSize:[19,19],iconAnchor:[9,9]})}).addTo(map)}
// Live navigation updates from the app: move the walker's dot, point its
// heading cone, follow them, and turn the map heading-up when asked.
let navMarker=null; let lastBearing=null; let lastCenter=null;
window.__ttNav=function(update){
  if(!update||!update.location)return;
  const latlng=[update.location.latitude,update.location.longitude];
  if(!navMarker){navMarker=L.marker(latlng,{interactive:false,zIndexOffset:1000,icon:L.divIcon({className:'',html:'<div class="nav-me"><div class="cone"></div><div class="dot"></div></div>',iconSize:[26,26],iconAnchor:[13,13]})}).addTo(map);}
  else{navMarker.setLatLng(latlng);}
  const heading=typeof update.heading==='number'&&isFinite(update.heading)?update.heading:null;
  const bearing=update.headingUp&&heading!==null?-heading:0;
  if(map.setBearing&&bearing!==lastBearing){map.setBearing(bearing);lastBearing=bearing;}
  const cone=navMarker.getElement()&&navMarker.getElement().querySelector('.cone');
  if(cone){
    if(heading===null){cone.style.display='none';}
    else{const bearing=map.getBearing?map.getBearing():0;cone.style.display='block';cone.style.transform='rotate('+(heading+bearing)+'deg)';}
  }
  const centerKey=latlng.join(',');
  if(update.follow&&centerKey!==lastCenter){map.setView(latlng,Math.max(map.getZoom(),18),{animate:true});lastCenter=centerKey;}
  if(!update.follow){lastCenter=null;}
};
window.addEventListener('message',(event)=>{
  if(event.source!==window.parent)return;
  try{const message=typeof event.data==='string'?JSON.parse(event.data):event.data;if(message&&message.type==='navigation'){window.__ttNav(message);}}catch(error){}
});
const destination=bathrooms.find((bathroom)=>bathroom.id===selectedId);
if(routeCoordinates&&routeCoordinates.length>1){
  const route=routeCoordinates.map((point)=>[point.latitude,point.longitude]);
  L.polyline(route,{pane:'routePane',color:'#ffffff',weight:9,opacity:0.9,interactive:false}).addTo(map);
  L.polyline(route,{pane:'routePane',color:'#1677ff',weight:5,opacity:1,interactive:false}).addTo(map);
  if(!navigation){map.fitBounds(route,{padding:[38,38],maxZoom:16});}
}
${
  navigation
    ? `// Safari draws the route but can leave it off screen until the page's layout
// is re-read (found with ?mapdebug, whose readout made the line appear). Re-read
// the route layer's layout after drawing, after each update, and every second.
function keepRouteVisible(){
  const pane=map.getPane('routePane');if(!pane)return;
  getComputedStyle(pane).transform;
  pane.querySelectorAll('svg,path').forEach((el)=>{el.getBoundingClientRect();getComputedStyle(el).transform;});
  const tiles=map.getPane('tilePane');if(tiles)getComputedStyle(tiles).transform;
}
const ttNavBase=window.__ttNav;window.__ttNav=function(update){ttNavBase(update);keepRouteVisible();};
map.on('moveend zoomend rotate',keepRouteVisible);
keepRouteVisible();setInterval(keepRouteVisible,1000);
`
    : ""
}
// Opt-in diagnostics (open the app with ?mapdebug): a readout of what the
// route layer holds, for browsers we can't inspect, like Safari on an iPhone.
let ttDebug=false;try{ttDebug=/[?&]mapdebug/.test(window.parent.location.search);}catch(error){}
if(ttDebug){
  const box=document.createElement('pre');box.id='tt-debug';
  box.style.cssText='position:fixed;left:4px;top:40%;z-index:9999;margin:0;padding:6px;max-width:92vw;white-space:pre-wrap;font:11px/1.3 monospace;background:#000c;color:#fff;border-radius:6px;pointer-events:none';
  document.body.appendChild(box);
  const errors=[];window.addEventListener('error',(event)=>errors.push(String(event.message||event.error)));
  const size=(el)=>{if(!el)return 'none';const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round).join(',');};
  const show=()=>{
    const pane=map.getPane('routePane');const paths=pane?pane.querySelectorAll('path'):[];const svg=pane&&pane.querySelector('svg');
    const style=(el)=>{if(!el)return '-';const c=getComputedStyle(el);return c.display+'/'+c.visibility+'/'+c.opacity+'/z'+c.zIndex+'/'+c.transformStyle+'/'+c.transform;};
    box.textContent=['nav '+navigation+' rotate '+!!map.getPane('rotatePane')+' bearing '+(map.getBearing?map.getBearing():'-'),
      'route pts '+(routeCoordinates?routeCoordinates.length:'null'),
      'pane parent '+(pane&&pane.parentElement?pane.parentElement.className:'-'),
      'pane '+style(pane),'svg '+size(svg)+' '+style(svg),
      'paths '+paths.length+' dlen '+Array.from(paths).map((p)=>(p.getAttribute('d')||'').length).join('/')+' box '+size(paths[1]),
      'map '+size(document.getElementById('map'))+' zoom '+map.getZoom(),
      'tiles '+style(map.getPane('tilePane')),
      'ua '+navigator.userAgent.slice(-60),
      'errors '+(errors.join(' | ')||'none')].join('\\n');
  };
  show();setInterval(show,1000);
}
</script></body></html>`;
}

export type MapMessage =
  | { type: "select"; id: string }
  | { type: "error" }
  | { type: "userpan" };

// Messages arrive as JSON strings from the map page. Anything else is ignored.
export function parseMapMessage(
  data: unknown
): MapMessage | null {
  let message: unknown = data;
  if (typeof data === "string") {
    try {
      message = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (
    typeof message !== "object" ||
    message === null ||
    Array.isArray(message)
  )
    return null;
  const { type, id } = message as {
    type?: unknown;
    id?: unknown;
  };
  if (type === "select" && typeof id === "string")
    return { type: "select", id };
  if (type === "error") return { type: "error" };
  if (type === "userpan") return { type: "userpan" };
  return null;
}

// Props for the web iframe. It is deliberately NOT sandboxed: an opaque-origin
// sandbox sends no Referer, and OpenStreetMap's tile usage policy blocks tile
// requests without one. The page only renders JSON-escaped data (safeJson) and
// never inserts bathroom text as HTML. Absolute fill avoids relying on
// percentage heights inside React Native Web's flex layout.
export function webMapFrameProps(html: string) {
  return {
    srcDoc: html,
    title: "Campus map",
    style: {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      border: 0,
      display: "block"
    }
  } as const;
}

// The phone WebView loads the page from a string; giving it the app's public
// web address means OpenStreetMap tile requests carry a Referer, as their tile
// usage policy requires.
export const MAP_PAGE_BASE_URL =
  "https://toilet-tracker-cal-poly.expo.app/";
