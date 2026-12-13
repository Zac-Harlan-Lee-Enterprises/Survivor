/**
 * Generates src/data/demo/fixtures/demo-season.json — the seed the app loads
 * in demo mode.
 *
 * REAL: the roster and their week 1 picks, supplied by the commissioner.
 * SYNTHETIC: the schedule (matchups, kickoff times, bye weeks). The real NFL
 * fixture list is not known here and is never invented as fact — the season
 * is flagged isSynthetic so the UI says so.
 * ABSENT: results. None were supplied, so none are fabricated; every pick is
 * pending and every player still holds all three lives.
 *
 * Deterministic (seeded PRNG) so the app, the tests and the screenshots agree.
 *
 * Run: npm run fixtures:generate
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  SeasonSnapshotSchema,
  deadlinesByWeek,
  describeEarlyPicks,
  findEarlyPicks,
  type LeagueMembership,
  type NFLGame,
  type NFLWeek,
  type Pick,
  type PlayerImage,
  type PlayerProfile,
  type SeasonSnapshot,
} from '../src/domain'

// ---------------------------------------------------------------------------
// Deterministic randomness (pick timestamps only — nothing about the schedule
// or anyone's results is generated)
// ---------------------------------------------------------------------------
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20260910)
const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))

// ---------------------------------------------------------------------------
// The roster (real league members) and the state of the season
//
// The PEOPLE and their week 1 picks are REAL, supplied by the commissioner.
// The SCHEDULE below is still synthetic — the real NFL fixture list is not
// known here and is never invented as fact, which is why the season carries
// isSynthetic: true and the app shows a banner saying so.
//
// No results are recorded, because none were supplied. Every week 1 pick is
// pending, every player has all three lives, and nothing has been fabricated
// about how anyone is doing. Enter real results in Commissioner → Results
// (or connect a provider) and the standings compute themselves.
// ---------------------------------------------------------------------------
const SEASON_YEAR = 2026
const LEAGUE_ID = 'demo-league'
const SEASON_ID = 'demo-2026'
const CREATED = '2026-08-15T14:00:00.000Z'

interface Person {
  id: string
  name: string
  /** Left unset on purpose: inventing nicknames or personality for real people
   *  would be fabrication. The commissioner can add them in the app. */
  nickname?: string
  tagline?: string
  role: LeagueMembership['role']
}
const PEOPLE: Person[] = [
  { id: 'maya-israel', name: 'Maya Israel', role: 'player' },
  { id: 'shahid-ali', name: 'Shahid Ali', role: 'player' },
  { id: 'dave-johnson', name: 'Dave Johnson', role: 'player' },
  { id: 'james-parker', name: 'James Parker', role: 'player' },
  { id: 'nate-adams', name: 'Nate Adams', role: 'player' },
  { id: 'stacey-markendorff', name: 'Stacey Markendorff', role: 'player' },
  { id: 'sheila-acker', name: 'Sheila Acker', role: 'player' },
  { id: 'dominic-green', name: 'Dominic Green', role: 'player' },
  { id: 'tracy-nelson', name: 'Tracy Nelson', role: 'player' },
  { id: 'bradley-riedell', name: 'Bradley Riedell', role: 'player' },
  { id: 'chloe-bourque', name: 'Chloe Bourque', role: 'player' },
  { id: 'jared-marks', name: 'Jared Marks', role: 'player' },
  { id: 'joseph-tomczuk', name: 'Joseph Tomczuk', role: 'player' },
  { id: 'corey-cowell', name: 'Corey Cowell', role: 'player' },
  { id: 'melanie-moeller', name: 'Melanie Moeller', role: 'player' },
  { id: 'jason-snook', name: 'Jason Snook', role: 'player' },
  { id: 'matt-hadley', name: 'Matt Hadley', role: 'player' },
  { id: 'mike-lancaster', name: 'Mike Lancaster', role: 'player' },
  { id: 'kc-walker', name: 'KC Walker', role: 'player' },
  { id: 'paul-lim', name: 'Paul Lim', role: 'player' },
  { id: 'tony-canody', name: 'Tony Canody', role: 'player' },
  { id: 'joanna-moss', name: 'Joanna Moss', role: 'player' },
  { id: 'allison-petty', name: 'Allison Petty', role: 'player' },
  { id: 'don-turner', name: 'Don Turner', role: 'player' },
  { id: 'cindy-mendoza', name: 'Cindy Mendoza', role: 'player' },
  { id: 'phyllis-collins', name: 'Phyllis Collins', role: 'player' },
  { id: 'wesley-childers', name: 'Wesley Childers', role: 'player' },
  { id: 'tina-bush', name: 'Tina Bush', role: 'player' },
  { id: 'craig-mowers', name: 'Craig Mowers', role: 'player' },
  // Commissioner: runs the league and holds the admin tools.
  { id: 'zac-harlan', name: 'Zac Harlan', role: 'commissioner' },
]

/**
 * [team, outcome] or [team, outcome, submittedAt].
 *
 * Outcomes are informational only: real results come from the provider. The
 * third element is when the pick was recorded, used
 * where it is known. Without it a plausible time is derived from kickoff,
 * which is fine for a backfilled week but wrong for a week whose deadline has
 * a real answer.
 */
type Outcome = 'W' | 'L' | 'T' | 'P'
/**
 * `sealed(receivedAt)`: the player has picked but the team is withheld until
 * the week's shared deadline. Only the receipt time is committed. The team
 * lives in the git-ignored data/local/pending-picks.json and is promoted into
 * the fixture by this generator once the week is locked (see AGENTS.md).
 */
type SealedEntry = ['SEALED', string]
type StoryEntry = [string, Outcome] | [string, Outcome, string] | SealedEntry
// Unused until a pick arrives before its deadline: write `10: sealed('<receipt ISO time>')`.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const sealed = (receivedAt: string): SealedEntry => ['SEALED', receivedAt]
const isSealed = (e: StoryEntry): e is SealedEntry => e[0] === 'SEALED'
type Story = Record<string, Record<number, StoryEntry | null>>

/**
 * Picks exactly as supplied. Every outcome is pending: no result is invented.
 *
 * Week 1 was imported from the commissioner's spreadsheet; later weeks were
 * collected by the commissioner and carry the date each pick was recorded.
 *
 * `2: null` means asked and silent by the deadline — a different fact from
 * unrecorded, and the one that costs a life.
 */
const STORY: Story = {
  'maya-israel': { 1: ['JAX', 'P'], 2: ['BAL', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-22T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-07T03:22:35.000Z'], 6: ['NE', 'P', '2026-10-14T12:55:49.000Z'], 7: ['HOU', 'P', '2026-10-21T03:16:12.000Z'] },
  'shahid-ali': { 1: ['BAL', 'P'], 2: ['SF', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T19:57:23.000Z'], 6: ['LAR', 'P', '2026-10-15T18:41:12.000Z'], 7: ['HOU', 'P', '2026-10-22T18:18:32.000Z'] },
  'dave-johnson': { 1: ['DET', 'P'], 2: ['BAL', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['CHI', 'P', '2026-10-01T15:00:00.000Z'], 5: ['CIN', 'P', '2026-10-08T15:55:13.000Z'], 6: ['IND', 'P', '2026-10-15T17:22:41.000Z'], 7: ['NYJ', 'P', '2026-10-22T18:14:49.000Z'] },
  'james-parker': { 1: ['DET', 'P'], 2: ['SF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['SEA', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T22:41:20.000Z'], 6: ['LAR', 'P', '2026-10-15T14:06:42.000Z'] },
  'nate-adams': { 1: ['LAC', 'P'], 2: ['TB', 'P', '2026-09-15T15:00:00.000Z'], 3: ['SF', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T19:36:53.000Z'] },
  'stacey-markendorff': { 1: ['LAC', 'P'], 2: ['SF', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-22T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-06T14:20:38.000Z'], 6: ['LAR', 'P', '2026-10-14T15:46:07.000Z'] },
  'sheila-acker': { 1: ['SEA', 'P'], 2: ['TB', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T13:33:36.000Z'], 6: ['LAR', 'P', '2026-10-15T16:06:59.000Z'] },
  // Week 4: named Baltimore, which he used in week 1. Not a valid pick, so the
  // commissioner ruled it a miss.
  'dominic-green': { 1: ['BAL', 'P'], 2: ['SF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: null, 5: ['DAL', 'P', '2026-10-06T14:23:12.000Z'], 6: ['NE', 'P', '2026-10-15T12:10:48.000Z'], 7: ['MIN', 'P', '2026-10-22T17:54:23.000Z'], 8: ['CIN', 'P', '2026-10-29T12:55:17.000Z'], 9: ['CHI', 'P', '2026-11-05T13:54:18.000Z'], 10: ['JAX', 'P', '2026-11-11T20:25:19.000Z'], 11: ['BUF', 'P', '2026-11-19T15:49:29.000Z'], 12: ['NYG', 'P', '2026-11-24T16:33:45.000Z'], 13: ['DEN', 'P', '2026-12-03T14:09:40.000Z'], 14: ['DET', 'P', '2026-12-10T17:47:34.000Z'] },
  // Same team as Sheila Acker — different players may ride the same team.
  'tracy-nelson': { 1: ['SEA', 'P'], 2: ['SF', 'P', '2026-09-16T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-05T15:00:00.000Z'], 6: ['LAR', 'P', '2026-10-15T19:02:25.000Z'], 7: ['DEN', 'P', '2026-10-22T18:02:42.000Z'], 8: ['CIN', 'P', '2026-10-28T17:14:40.000Z'], 9: ['DET', 'P', '2026-11-03T23:46:41.000Z'], 10: ['JAX', 'P', '2026-11-11T22:12:00.000Z'], 11: ['BUF', 'P', '2026-11-17T15:25:58.000Z'], 12: ['WAS', 'P', '2026-11-25T21:47:09.000Z'], 13: ['TB', 'P', '2026-12-01T14:38:24.000Z'], 14: ['CHI', 'P', '2026-12-09T02:21:07.714Z'] },
  // Third player on the Lions, alongside Dave Johnson and James Parker.
  'bradley-riedell': { 1: ['DET', 'P'], 2: ['CHI', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-22T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-05T13:04:46.000Z'], 6: ['SF', 'P', '2026-10-13T12:03:18.000Z'], 7: ['HOU', 'P', '2026-10-20T13:44:28.000Z'] },
  'chloe-bourque': { 1: ['JAX', 'P'], 2: ['TB', 'P', '2026-09-16T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T15:14:19.000Z'], 6: ['IND', 'P', '2026-10-15T16:27:58.000Z'] },
  'jared-marks': { 1: ['LAC', 'P'], 2: null, 3: ['BUF', 'P', '2026-09-22T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T15:00:27.000Z'] },
  'joseph-tomczuk': { 1: ['JAX', 'P'], 2: ['TB', 'P', '2026-09-17T15:00:00.000Z'], 3: ['PHI', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T20:07:38.000Z'] },
  'corey-cowell': { 1: ['PIT', 'P'], 2: ['TB', 'P', '2026-09-17T15:00:00.000Z'], 3: ['SEA', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['HOU', 'P', '2026-10-08T19:43:01.000Z'], 6: ['IND', 'P', '2026-10-15T22:02:57.000Z'] },
  'melanie-moeller': { 1: ['LAC', 'P'], 2: ['PHI', 'P', '2026-09-17T15:00:00.000Z'], 3: ['SF', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['CIN', 'P', '2026-10-08T19:39:50.000Z'], 6: ['NE', 'P', '2026-10-14T20:08:53.000Z'], 7: ['HOU', 'P', '2026-10-22T18:06:04.000Z'], 8: ['JAX', 'P', '2026-10-29T21:32:38.000Z'], 9: ['CHI', 'P', '2026-11-05T14:55:55.000Z'], 10: ['BUF', 'P', '2026-11-11T21:12:45.000Z'], 11: ['KC', 'P', '2026-11-19T16:51:11.000Z'], 12: ['DAL', 'P', '2026-11-24T18:48:17.000Z'] },
  'jason-snook': { 1: ['JAX', 'P'], 2: ['SF', 'P', '2026-09-15T15:00:00.000Z'], 3: ['DET', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T19:59:20.000Z'], 6: ['LAR', 'P', '2026-10-15T18:42:04.000Z'], 7: ['CAR', 'P', '2026-10-20T13:38:42.000Z'] },
  'matt-hadley': { 1: ['GB', 'P'], 2: ['SF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T15:52:57.000Z'], 6: ['LAR', 'P', '2026-10-15T15:13:32.000Z'] },
  'mike-lancaster': { 1: ['SEA', 'P'], 2: ['SF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T17:45:05.000Z'], 6: ['LAR', 'P', '2026-10-15T18:44:29.000Z'], 7: ['HOU', 'P', '2026-10-22T18:22:16.000Z'] },
  'kc-walker': { 1: ['JAX', 'P'], 2: ['TB', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-22T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T22:19:50.000Z'], 6: ['LAR', 'P', '2026-10-14T12:48:38.000Z'] },
  'paul-lim': { 1: ['JAX', 'P'], 2: ['TB', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['WAS', 'P', '2026-10-08T00:30:34.000Z'], 6: ['LAR', 'P', '2026-10-15T14:03:10.000Z'] },
  'tony-canody': { 1: ['LAC', 'P'], 2: ['CLE', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-06T14:17:53.000Z'], 6: ['LAR', 'P', '2026-10-13T13:56:00.000Z'] },
  // First player on the Cowboys.
  'joanna-moss': { 1: ['DAL', 'P'], 2: ['BUF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['SEA', 'P', '2026-09-23T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['HOU', 'P', '2026-10-08T18:54:51.000Z'], 6: ['IND', 'P', '2026-10-14T13:33:18.000Z'] },
  'allison-petty': { 1: ['DET', 'P'], 2: ['BUF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['CIN', 'P', '2026-10-08T21:49:26.000Z'], 6: ['IND', 'P', '2026-10-15T20:12:07.000Z'], 7: ['NYJ', 'P', '2026-10-22T18:26:14.000Z'], 8: ['GB', 'P', '2026-10-29T22:39:08.000Z'], 9: ['SF', 'P', '2026-11-06T00:08:18.000Z'], 10: ['JAX', 'P', '2026-11-12T02:36:58.000Z'], 11: ['HOU', 'P', '2026-11-20T00:00:37.000Z'], 12: ['DAL', 'P', '2026-11-25T20:26:32.000Z'] },
  'don-turner': { 1: ['PIT', 'P'], 2: ['BAL', 'P', '2026-09-15T15:00:00.000Z'], 3: ['SEA', 'P', '2026-09-24T15:00:00.000Z'], 4: ['DET', 'P', '2026-10-01T15:00:00.000Z'] },
  'cindy-mendoza': { 1: ['JAX', 'P'], 2: ['SF', 'P', '2026-09-15T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-23T15:00:00.000Z'], 4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'], 5: ['CIN', 'P', '2026-10-07T20:13:08.000Z'], 6: ['NE', 'P', '2026-10-15T13:49:22.000Z'], 7: ['HOU', 'P', '2026-10-22T17:59:20.000Z'], 8: ['LAR', 'P', '2026-10-29T17:09:34.000Z'], 9: ['DET', 'P', '2026-11-05T15:56:09.000Z'], 10: ['SEA', 'P', '2026-11-11T18:05:29.000Z'], 11: ['BUF', 'P', '2026-11-18T18:24:12.000Z'], 12: ['NYG', 'P', '2026-11-25T19:15:42.000Z'], 13: ['DEN', 'P', '2026-12-01T19:28:52.000Z'], 14: ['CHI', 'P', '2026-12-09T21:58:17.000Z'] },
  'phyllis-collins': { 1: ['SEA', 'P'], 2: ['BUF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['GB', 'P', '2026-09-24T15:00:00.000Z'], 4: ['PIT', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T22:22:13.000Z'] },
  'wesley-childers': { 1: ['DET', 'P'], 2: ['SF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-08T19:38:22.000Z'] },
  'tina-bush': { 1: ['DET', 'P'], 2: null, 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BUF', 'P', '2026-10-01T15:00:00.000Z'], 5: ['NE', 'P', '2026-10-08T22:06:29.000Z'], 6: ['LAR', 'P', '2026-10-15T21:40:19.000Z'] },
  // Seventh player on the Chargers. No week 2 pick was recorded by the lock.
  'craig-mowers': { 1: ['LAC', 'P'], 2: null, 3: ['KC', 'P', '2026-09-22T15:00:00.000Z'], 4: ['CHI', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-05T13:34:26.000Z'] },
  'zac-harlan': { 1: ['LAC', 'P'], 2: ['SF', 'P', '2026-09-17T15:00:00.000Z'], 3: ['KC', 'P', '2026-09-24T15:00:00.000Z'], 4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'], 5: ['DAL', 'P', '2026-10-07T11:34:29.000Z'], 6: ['LAR', 'P', '2026-10-15T12:17:31.000Z'] },
}

// ---------------------------------------------------------------------------
// Schedule — the REAL fixture list, cached by `npm run schedule:fetch`
//
// Reading a committed cache (rather than calling ESPN here) keeps fixture
// generation deterministic and offline-capable. If the cache is missing the
// build fails loudly instead of quietly inventing matchups: a made-up schedule
// shown as real is exactly the failure this project must not have.
// ---------------------------------------------------------------------------
interface CachedSchedule {
  seasonYear: number
  source: string
  fetchedAt: string
  weeks: Array<{ week: NFLWeek; games: NFLGame[] }>
}

const schedulePath = resolve(process.cwd(), 'scripts/data', `nfl-${SEASON_YEAR}-schedule.json`)
if (!existsSync(schedulePath)) {
  console.error(`Missing ${schedulePath}. Run: npm run schedule:fetch`)
  process.exit(1)
}
const cached = JSON.parse(readFileSync(schedulePath, 'utf8')) as CachedSchedule

const games: NFLGame[] = []
const weeks: NFLWeek[] = []
for (const entry of cached.weeks) {
  weeks.push(entry.week)
  games.push(...entry.games)
}

// ---------------------------------------------------------------------------
// People, picks, images
// ---------------------------------------------------------------------------
const memberships: LeagueMembership[] = PEOPLE.map((p) => ({
  id: `m-${p.id}`,
  leagueId: LEAGUE_ID,
  seasonId: SEASON_ID,
  playerId: p.id,
  role: p.role,
  status: 'active',
  joinedAt: CREATED,
}))
/**
 * Real headshots, imported from the commissioner's photo folder by
 * `npm run headshots:import` (which writes public/headshots/manifest.json).
 * A player with no photo simply has no image record and falls back to the
 * default avatar — nothing stands in for a real person's face.
 */
interface ManifestEntry {
  contentType: PlayerImage['contentType']
  sizeBytes: number
  width: number
  height: number
  variants: { thumb: string; medium: string }
}
const manifestPath = resolve(process.cwd(), 'public/headshots/manifest.json')
const manifest: Record<string, ManifestEntry> = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, ManifestEntry>)
  : {}

const images: PlayerImage[] = PEOPLE.flatMap((p) => {
  const entry = manifest[p.id]
  if (!entry) return []
  return [
    {
      id: `img-${p.id}`,
      playerId: p.id,
      contentType: entry.contentType,
      sizeBytes: entry.sizeBytes,
      width: entry.width,
      height: entry.height,
      variants: entry.variants,
      createdAt: CREATED,
    },
  ]
})
const withPhoto = new Set(images.map((i) => i.playerId))

const profiles: PlayerProfile[] = PEOPLE.map((p) => ({
  playerId: p.id,
  displayName: p.name,
  nickname: p.nickname,
  tagline: p.tagline,
  imageId: withPhoto.has(p.id) ? `img-${p.id}` : null,
}))

// ---------------------------------------------------------------------------
// Seal: no team for a week that has not locked may reach anything committed
// or bundled. Teams for unlocked weeks live only in data/local/ (git-ignored).
// ---------------------------------------------------------------------------
/** { "<playerId>": { "<week>": "<TEAM>" } } — local only, never committed. */
type Pending = Record<string, Record<string, string>>
const pendingPath = resolve(process.cwd(), 'data/local/pending-picks.json')
const pending: Pending = existsSync(pendingPath)
  ? (JSON.parse(readFileSync(pendingPath, 'utf8')) as Pending)
  : {}
const now = new Date()

function assemble(picks: Pick[], hiddenPicks: Array<{ playerId: string; week: number }>) {
  return SeasonSnapshotSchema.parse(buildSnapshot(picks, hiddenPicks))
}

// Week deadlines, from the real schedule and the real clock.
const deadlines = deadlinesByWeek(assemble([], []), now)
const isLocked = (week: number) => {
  const d = deadlines.get(week)
  return d != null && now.getTime() >= new Date(d).getTime()
}

const picks: Pick[] = []
const hiddenPicks: Array<{ playerId: string; week: number }> = []
for (const [playerId, story] of Object.entries(STORY)) {
  for (const [weekStr, entry] of Object.entries(story)) {
    if (!entry) continue
    const week = Number(weekStr)
    const localTeam = pending[playerId]?.[weekStr]
    let teamId: string
    let suppliedAt: string | undefined
    if (isSealed(entry)) {
      // Promote only once the week has locked; until then the stub is all there is.
      if (!isLocked(week) || !localTeam) {
        if (isLocked(week) && !localTeam) {
          console.warn(
            `week ${week} is locked but ${playerId} has no team in data/local/pending-picks.json; ` +
              'leaving the stub. Replace sealed(...) in STORY with the team to record it.',
          )
        }
        hiddenPicks.push({ playerId, week })
        continue
      }
      teamId = localTeam
      suppliedAt = entry[1]
    } else {
      ;[teamId, , suppliedAt] = entry
    }
    const game = games.find(
      (g) => g.week === week && (g.homeTeamId === teamId || g.awayTeamId === teamId),
    )
    if (!game) {
      throw new Error(
        `${playerId} picked ${teamId} in week ${week}, but that team has no game in the real schedule. ` +
          'Check the pick, or refresh the cache with: npm run schedule:fetch',
      )
    }
    // Use the real submission time where it is known. Otherwise derive a
    // deterministic one, anchored on the week's FIRST kickoff rather than this
    // game's: the deadline is shared by the whole week, so anchoring on a late
    // Sunday or Monday game invents picks submitted after it had passed.
    const weekOpensAt = Math.min(
      ...games.filter((g) => g.week === week).map((g) => new Date(g.kickoffAt).getTime()),
    )
    const submittedAt =
      suppliedAt ?? new Date(weekOpensAt - (6 + between(1, 66)) * 3_600_000).toISOString()
    picks.push({
      id: `pick-${playerId}-${week}`,
      leagueId: LEAGUE_ID,
      seasonId: SEASON_ID,
      playerId,
      week,
      teamId,
      gameId: game.id,
      submittedAt,
      updatedAt: submittedAt,
      version: 1,
      // Week 1 came from the spreadsheet import; later weeks were collected by
      // the commissioner, not entered by players.
      source: week === 1 ? 'import' : 'commissioner',
    })
  }
}

function buildSnapshot(picks: Pick[], hiddenPicks: Array<{ playerId: string; week: number }>) {
  return {
    league: {
      id: LEAGUE_ID,
      name: 'The Sunday Survivors',
      tagline: 'One pick. Three lives. No mercy.',
      // Name and tagline are placeholders — rename in Commissioner → Settings.
      createdAt: CREATED,
      settings: {
        defaultLives: 3,
        tieCountsAsMiss: true,
        missingPickCountsAsMiss: true,
        cancelledGamePolicy: 'void',
        // The league's rule, as it has always been: one winner. If everyone left
        // goes out in the same week, they all carry on until one survives a week.
        simultaneousEliminationPolicy: 'play-it-out',
        hidePicksUntilLocked: true,
        displayTimeZone: 'America/Chicago',
      },
      currentSeasonId: SEASON_ID,
    },
    season: {
      id: SEASON_ID,
      leagueId: LEAGUE_ID,
      year: SEASON_YEAR,
      label: '2026 Season',
      startWeek: 1,
      endWeek: 18,
      status: 'active',
      isSynthetic: false,
      notes:
        `Real roster, real week 1 picks, and the real NFL schedule (${cached.source}, cached ${cached.fetchedAt}). ` +
        'Live scores refresh from the same provider in Commissioner → Results; the commissioner can ' +
        'always enter or correct a result by hand.',
    },
    memberships,
    profiles,
    images,
    picks,
    hiddenPicks,
    games,
    weeks,
    gameOverrides: [],
    decision: null,
  }
}

const snapshot: SeasonSnapshot = assemble(picks, hiddenPicks)

// The guard: fail loudly rather than write a fixture that shows a sealed pick.
const early = findEarlyPicks(snapshot, now)
if (early.length > 0) {
  console.error(`SEAL GUARD: ${describeEarlyPicks(early)}`)
  process.exit(1)
}

const out = resolve(process.cwd(), 'src/data/demo/fixtures')
mkdirSync(out, { recursive: true })
writeFileSync(resolve(out, 'demo-season.json'), JSON.stringify(snapshot, null, 2) + '\n')
console.log(
  `wrote demo-season.json: ${games.length} games, ${picks.length} picks, ${profiles.length} players`,
)
