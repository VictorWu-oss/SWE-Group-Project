// How the explore map frames itself. Pure so it can be unit tested in Node.
//
// - Searching or filtering frames the matching pins (it never jumps to the
//   user's location just because they typed).
// - Pressing "center on me" centers on the user until the search, filters
//   or selection change; viewKey identifies those at the time of the press.
export type RecenterPress = { count: number; viewKey: string };

export function exploreMapFraming({
  search,
  hasActiveFilters,
  viewKey,
  recenter
}: {
  search: string;
  hasActiveFilters: boolean;
  viewKey: string;
  recenter: RecenterPress | null;
}) {
  const centerOnUser =
    recenter !== null && recenter.viewKey === viewKey;
  return {
    fitToPins: search.trim() !== "" || hasActiveFilters,
    centerOnUser,
    recenter: centerOnUser ? recenter.count : 0
  };
}
