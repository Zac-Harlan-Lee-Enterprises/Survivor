// Build-output scan used by scripts/check-sealed-picks.ts (kept out of the domain: it is tooling).

/**
 * Looks for pick records of unlocked weeks in built JavaScript, JSON or HTML.
 * Two signals, both independent of how the text is quoted or escaped
 * (`"x"`, `'x'`, `\"x\"` inside JSON.parse strings):
 *  - a pick id `pick-<player>-<week>`;
 *  - a `gameId` key whose value is a game id of that week (`<year>-w<WW>-...`, zero-padded in the data, whatever quote, backtick or escape precedes it).
 */
export function findEarlyPickIdsInText(text: string, weeks: Iterable<number>): string[] {
  const hits: string[] = []
  for (const week of weeks) {
    const ids = new RegExp(`pick-[a-z0-9-]*-${week}(?![0-9A-Za-z-])`, 'g')
    for (const m of text.matchAll(ids)) hits.push(m[0])
    const games = new RegExp(`gameId[^A-Za-z0-9]{0,8}\\d{4}-w0*${week}-[A-Za-z]+`, 'g')
    for (const m of text.matchAll(games)) hits.push(m[0])
  }
  return hits
}
