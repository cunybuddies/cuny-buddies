// Hobbies two users have in common. Matching ignores case and surrounding
// spaces ("chess" and " Chess " are the same hobby), but the result keeps the
// other user's spelling, since that is what their profile shows.
export function sharedHobbies(mine: string[], theirs: string[]): string[] {
  const normalize = (h: string) => h.trim().toLowerCase();
  const myHobbies = new Set(mine.map(normalize).filter(Boolean));
  const seen = new Set<string>();

  return theirs.filter((h) => {
    const key = normalize(h);
    if (!key || !myHobbies.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
