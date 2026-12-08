# Campus bathroom data source

## Building hours research

Cal Poly's [event planning guide](https://policy.calpoly.edu/cap/100/docs/event-planning-resource.pdf#page=20)
describes general university hours of 7 a.m. to 10 p.m. daily, but calls
out exceptions and says to verify individual hours. These are not confirmed
opening times for a particular building or bathroom. Holidays, card access,
maintenance, and other restrictions can change access.

[ASI's facility hours](https://www.asi.calpoly.edu/facilities/facility-hours/)
publish regular 2026–27 schedules and special hours for the Recreation Center
and the first and second floors of the University Union. The app presents
these as building information, separately from restroom open/closed status.
The regular schedules have date limits and do not include special hours.
Consult ASI for current schedules and entry requirements. The guide specifically
excludes the Performing Arts Center, University Union, Kennedy Library, and
outdoor locations from general hours; venue-specific access remains unknown
for other facilities without a confirmed schedule.

For building 36, the [Cal Poly Police contact page](https://afd.calpoly.edu/police/slo/contact)
lists Public Safety Reception Center hours as Monday–Friday, 8 a.m.–5 p.m.
Those are reception hours, not confirmed restroom hours. Entries without a
building-specific schedule display general university hours with an explicit
warning that the building's hours are unconfirmed and exceptions may apply.

As of December 7, 2026, Cal Poly's [facilities notices](https://afd.calpoly.edu/facilities/about/news/)
report a first-floor men's and women's restroom renovation in Graphic Arts
through July 12, 2027. The notice does not identify specific room numbers.

Some unverified restroom entries include location information transcribed from
Cal Poly's historical building floor plans. Their `floorPlanSource` fields link
the applicable building plan; `verificationSource` records the separate
historical room-use source. These notes describe locations shown in an older
plan and do not verify current restroom signage, access, amenities, or hours.

The mobile map also uses approximate building-center coordinates for buildings
10, 11, 17, 19, 22, 25, 38, 40, and 53 from OpenStreetMap contributors, via Mapcarta:
[10](https://mapcarta.com/W45600390),
[11](https://mapcarta.com/W45638391),
[17](https://mapcarta.com/W45600368),
[19](https://mapcarta.com/W45600394),
[22](https://mapcarta.com/W45600407),
[25](https://mapcarta.com/W45637333),
[38](https://mapcarta.com/W45600389), and
[40](https://mapcarta.com/W38939878), and
[53](https://mapcarta.com/W45638393).
OpenStreetMap data is available under the
[Open Database License](https://www.openstreetmap.org/copyright). These
coordinates are approximate building locations, not restroom entrances.
The approximate location for building 42 comes from
[Wikipedia's Mott Athletics Center coordinates](https://en.wikipedia.org/wiki/Robert_A._Mott_Athletics_Center).

## What is available

The official [Cal Poly Interactive Map](https://maps.calpoly.edu/) is a public
ArcGIS Experience Builder map published by Cal Poly Facilities Management
Department. Its [public ArcGIS item metadata](https://www.arcgis.com/sharing/rest/content/items/5d3c7ce97866487eac63664dff9fb946?f=json)
describes the map as including gender-restroom locations and says its data is
current as of June 2024 and updated as needed. Its disclaimer says information
is advisory, provided as-is, and without warranties.

The map configuration contains a **Gender Inclusive Restroom** point layer.
Its public [layer metadata](https://services6.arcgis.com/2p89s65aBU4qN9v4/arcgis/rest/services/Gender_Inclusive_Restroom/FeatureServer/40?f=json)
advertises query capability and fields including building number/name, room,
type, single/multi-stall, public status, accessibility, location/access notes,
latitude/longitude, and floor. A count-only request to its query endpoint
returned 66 records on November 1, 2026:

`https://services6.arcgis.com/2p89s65aBU4qN9v4/arcgis/rest/services/Gender_Inclusive_Restroom/FeatureServer/40/query?where=1%3D1&returnCountOnly=true&f=json`

This is a subset/category, not a complete list of all campus bathrooms. It
does not validate the project's current demo locations and does not provide
evidence for unrelated amenities or opening hours.

## Why records were not imported

The published web-map configuration marks this layer `disableExport: true`.
The user chose to keep demo seed data rather than copy records from the layer.
Accordingly, no restroom features or coordinates were scraped/imported into the
project. The checked-in demo records remain explicitly marked as demo. The
official map is still a useful source for a future, campus-approved integration
after confirming data freshness, licensing/attribution, update expectations,
and the intended subset of restrooms.

## Attribution and limitations

Credit Cal Poly Facilities Management Department and link the official
interactive map if this source is later used. Treat the map as advisory and
its data as potentially stale. Do not infer access restrictions, verify
accessibility from the field label alone, or extrapolate from the gender-
inclusive subset to all public bathrooms. Confirm with the data owner before
publishing any copied or repackaged dataset.
