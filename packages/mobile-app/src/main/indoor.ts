// Inside-the-building directions built from room numbers. Cal Poly does not
// publish floor plans, so the floor is estimated from the usual numbering
// (the first digit of a 3-digit room number: 103 → 1st floor, 203A → 2nd).
// A location note from Cal Poly's restroom map wins over the estimate.
// Pure so it can be unit tested in Node.

export function roomFloor(room: string): number | null {
  const match = /^[A-Z]?([1-9])\d{2}[A-Z]?$/i.exec(room.trim());
  return match ? Number(match[1]) : null;
}

function ordinal(value: number) {
  const suffix =
    value % 10 === 1 && value % 100 !== 11
      ? "st"
      : value % 10 === 2 && value % 100 !== 12
        ? "nd"
        : value % 10 === 3 && value % 100 !== 13
          ? "rd"
          : "th";
  return `${value}${suffix}`;
}

function roomsLabel(rooms: string[]) {
  return `${rooms.length > 1 ? "Rooms" : "Room"} ${rooms.join(", ")}`;
}

// "All-gender restrooms · Rooms 103, 203A" → ["103", "203A"].
export function roomsFromName(name: string): string[] {
  const match = /\bRooms?\s+([^·]+)$/i.exec(name);
  if (!match || /not specified/i.test(match[1])) return [];
  return match[1]
    .split(",")
    .map((room) => room.trim())
    .filter(Boolean);
}

export function indoorSteps({
  name,
  indoorDirections
}: {
  name: string;
  indoorDirections: string | null;
}): string[] {
  const rooms = roomsFromName(name);
  const note = indoorDirections?.trim() || null;
  // Directions written from Cal Poly's floor plans: one line per room.
  if (note && note.includes("\n"))
    return note
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  // A note that already says the floor is Cal Poly's word: don't second-guess it.
  if (note && /floor/i.test(note))
    return rooms.length ? [note, roomsLabel(rooms)] : [note];

  const byFloor = new Map<number, string[]>();
  const unknown: string[] = [];
  for (const room of rooms) {
    const floor = roomFloor(room);
    if (floor === null) unknown.push(room);
    else
      byFloor.set(floor, [...(byFloor.get(floor) ?? []), room]);
  }
  const steps = [...byFloor.entries()]
    .sort(([first], [second]) => first - second)
    .map(([floor, floorRooms]) => {
      const climb = floor - 1;
      const how =
        climb > 0
          ? ` (go up ${climb} ${climb === 1 ? "floor" : "floors"})`
          : "";
      return `${ordinal(floor)} floor${how}: ${roomsLabel(floorRooms)}`;
    });
  if (unknown.length)
    steps.push(
      `${roomsLabel(unknown)} (floor not shown in the room number)`
    );
  return note ? [note, ...steps] : steps;
}
