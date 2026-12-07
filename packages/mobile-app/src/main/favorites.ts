// Starred bathrooms go in a "Favorites" section at the top of the list, in
// the list's current order, and leave their building sections (a building
// left empty is dropped). Pure so it can be unit tested in Node.
type Section<T> = { title: string; data: T[] };

export function withFavoritesSection<
  T extends { bathroom: { id: string } }
>(
  sections: Section<T>[],
  favoriteIds: Set<string>
): Section<T>[] {
  if (favoriteIds.size === 0) return sections;
  const favorites: T[] = [];
  const rest: Section<T>[] = [];
  for (const section of sections) {
    const remaining: T[] = [];
    for (const entry of section.data) {
      if (favoriteIds.has(entry.bathroom.id))
        favorites.push(entry);
      else remaining.push(entry);
    }
    if (remaining.length)
      rest.push({ ...section, data: remaining });
  }
  return favorites.length
    ? [{ title: "Favorites", data: favorites }, ...rest]
    : sections;
}
