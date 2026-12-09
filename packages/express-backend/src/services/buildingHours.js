// Building hours are contextual information, not verified restroom schedules.
const seedData = require("../../data/bathrooms.seed.json");
const campusBuildings = new Set(
  seedData.map((entry) => entry.building)
);
const academicBuildings = new Set([
  "Administration Building (1)",
  "Cotchett Education Building (2)",
  "Business Building (3)",
  "Research Development Center Building (4)",
  "Architecture & Environmental Design Building (5)",
  "Alan A. Erhart Agriculture Building (10)",
  "Agricultural Sciences Building (11)",
  "Frank E. Pilling Building (14)",
  "Mustang Commons Building (15)",
  "Crop Science Building (17)",
  "Engineering East Building (20)",
  "Center for Engineering Excellence (20A)",
  "Engineering West Building (21)",
  "English Building (22)",
  "Food Processing Building (24)",
  "Faculty Offices East Building (25)",
  "Graphic Arts Building (26)",
  "Clyde P. Fisher Science Hall (33)",
  "Walter F. Dexter Building (34)",
  "Mathematics and Science Building (38)",
  "Engineering South Building (40)",
  "Kinesiology Building (43A)",
  "H.P. Davidson Music Center (45)",
  "Faculty Offices North Building (47)",
  "Science Building (52)",
  "Science North Building (53)",
  "Student Services Building (124)",
  "E. & J. Gallo Building (156)",
  "Engineering IV Building (192)"
]);

function buildingHoursInfo(building) {
  if (building === "Recreation Center Building (43)")
    return "Recreation Center regular academic-year hours (Aug 24, 2026–May 30, 2027): Monday–Friday 6 a.m.–midnight; Saturday–Sunday 8 a.m.–10 p.m. Special hours and access restrictions apply; check ASI Cal Poly Facility Hours.";
  if (building === "University Union Building (65)")
    return "University Union regular academic-year hours (2026–27): Monday–Friday 6 a.m.–midnight; Saturday–Sunday 8 a.m.–midnight. Floor schedules and special hours vary; check ASI Cal Poly Facility Hours.";
  if (building === "University Police Building (36)")
    return "Public Safety Reception Center: Monday–Friday 8 a.m.–5 p.m. These are reception hours; restroom and building access hours are unconfirmed.";
  if (
    building === "Christopher Cohan Performing Arts Center (6)"
  )
    return "Building hours are unconfirmed. Cal Poly's general university hours are 7 a.m.–10 p.m. daily, but the Performing Arts Center is an explicit exception; confirm access before visiting.";
  if (academicBuildings.has(building))
    return "Cal Poly lists general university hours as 7 a.m.–10 p.m. daily. This does not confirm this building's hours or restroom access; holidays and exceptions apply.";
  if (campusBuildings.has(building))
    return "Building hours are unconfirmed. Cal Poly lists general university hours as 7 a.m.–10 p.m. daily, but exceptions apply, including outdoor locations; confirm access before visiting.";
  return null;
}

module.exports = { buildingHoursInfo };
