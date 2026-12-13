/**
 * The season's picks as supplied: pure data, no logic, so the seal test can read
 * it. A team for a week that has not locked must NEVER appear here: write
 * `sealed('<receipt>')` (the receipt time is public) and keep the team in the
 * git-ignored data/local/pending-picks.json. tests/unit/storySeal.test.ts fails
 * on any other entry for an open week. See AGENTS.md "Recording picks safely".
 */
/**
 * [team, outcome] or [team, outcome, submittedAt].
 *
 * Outcomes are informational only: real results come from the provider. The
 * third element is when the pick was recorded, used
 * where it is known. Without it a plausible time is derived from kickoff,
 * which is fine for a backfilled week but wrong for a week whose deadline has
 * a real answer.
 */
export type Outcome = 'W' | 'L' | 'T' | 'P'
/**
 * `sealed(receivedAt)`: the player has picked but the team is withheld until
 * the week's shared deadline. Only the receipt time is committed. The team
 * lives in the git-ignored data/local/pending-picks.json and is promoted into
 * the fixture by this generator once the week is locked (see AGENTS.md).
 */
export type SealedEntry = ['SEALED', string]
export type StoryEntry = [string, Outcome] | [string, Outcome, string] | SealedEntry
export const sealed = (receivedAt: string): SealedEntry => ['SEALED', receivedAt]
export const isSealed = (e: StoryEntry): e is SealedEntry => e[0] === 'SEALED'
export type Story = Record<string, Record<number, StoryEntry | null>>

/**
 * Picks exactly as supplied. Every outcome is pending: no result is invented.
 *
 * Week 1 was imported from the commissioner's spreadsheet; later weeks were
 * collected by the commissioner and carry the date each pick was recorded.
 *
 * `2: null` means asked and silent by the deadline — a different fact from
 * unrecorded, and the one that costs a life.
 */
export const STORY: Story = {
  'maya-israel': {
    1: ['JAX', 'P'],
    2: ['BAL', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-22T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-07T03:22:35.000Z'],
    6: ['NE', 'P', '2026-10-14T12:55:49.000Z'],
    7: ['HOU', 'P', '2026-10-21T03:16:12.000Z'],
  },
  'shahid-ali': {
    1: ['BAL', 'P'],
    2: ['SF', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T19:57:23.000Z'],
    6: ['LAR', 'P', '2026-10-15T18:41:12.000Z'],
    7: ['HOU', 'P', '2026-10-22T18:18:32.000Z'],
  },
  'dave-johnson': {
    1: ['DET', 'P'],
    2: ['BAL', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['CHI', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['CIN', 'P', '2026-10-08T15:55:13.000Z'],
    6: ['IND', 'P', '2026-10-15T17:22:41.000Z'],
    7: ['NYJ', 'P', '2026-10-22T18:14:49.000Z'],
  },
  'james-parker': {
    1: ['DET', 'P'],
    2: ['SF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['SEA', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T22:41:20.000Z'],
    6: ['LAR', 'P', '2026-10-15T14:06:42.000Z'],
  },
  'nate-adams': {
    1: ['LAC', 'P'],
    2: ['TB', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['SF', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T19:36:53.000Z'],
  },
  'stacey-markendorff': {
    1: ['LAC', 'P'],
    2: ['SF', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-22T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-06T14:20:38.000Z'],
    6: ['LAR', 'P', '2026-10-14T15:46:07.000Z'],
  },
  'sheila-acker': {
    1: ['SEA', 'P'],
    2: ['TB', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T13:33:36.000Z'],
    6: ['LAR', 'P', '2026-10-15T16:06:59.000Z'],
  },
  // Week 4: named Baltimore, which he used in week 1. Not a valid pick, so the
  // commissioner ruled it a miss.
  'dominic-green': {
    1: ['BAL', 'P'],
    2: ['SF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: null,
    5: ['DAL', 'P', '2026-10-06T14:23:12.000Z'],
    6: ['NE', 'P', '2026-10-15T12:10:48.000Z'],
    7: ['MIN', 'P', '2026-10-22T17:54:23.000Z'],
    8: ['CIN', 'P', '2026-10-29T12:55:17.000Z'],
    9: ['CHI', 'P', '2026-11-05T13:54:18.000Z'],
    10: ['JAX', 'P', '2026-11-11T20:25:19.000Z'],
    11: ['BUF', 'P', '2026-11-19T15:49:29.000Z'],
    12: ['NYG', 'P', '2026-11-24T16:33:45.000Z'],
    13: ['DEN', 'P', '2026-12-03T14:09:40.000Z'],
    14: ['DET', 'P', '2026-12-10T17:47:34.000Z'],
  },
  // Same team as Sheila Acker — different players may ride the same team.
  'tracy-nelson': {
    1: ['SEA', 'P'],
    2: ['SF', 'P', '2026-09-16T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-05T15:00:00.000Z'],
    6: ['LAR', 'P', '2026-10-15T19:02:25.000Z'],
    7: ['DEN', 'P', '2026-10-22T18:02:42.000Z'],
    8: ['CIN', 'P', '2026-10-28T17:14:40.000Z'],
    9: ['DET', 'P', '2026-11-03T23:46:41.000Z'],
    10: ['JAX', 'P', '2026-11-11T22:12:00.000Z'],
    11: ['BUF', 'P', '2026-11-17T15:25:58.000Z'],
    12: ['WAS', 'P', '2026-11-25T21:47:09.000Z'],
    13: ['TB', 'P', '2026-12-01T14:38:24.000Z'],
    14: ['CHI', 'P', '2026-12-09T02:21:07.714Z'],
  },
  // Third player on the Lions, alongside Dave Johnson and James Parker.
  'bradley-riedell': {
    1: ['DET', 'P'],
    2: ['CHI', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-22T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-05T13:04:46.000Z'],
    6: ['SF', 'P', '2026-10-13T12:03:18.000Z'],
    7: ['HOU', 'P', '2026-10-20T13:44:28.000Z'],
  },
  'chloe-bourque': {
    1: ['JAX', 'P'],
    2: ['TB', 'P', '2026-09-16T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T15:14:19.000Z'],
    6: ['IND', 'P', '2026-10-15T16:27:58.000Z'],
  },
  'jared-marks': {
    1: ['LAC', 'P'],
    2: null,
    3: ['BUF', 'P', '2026-09-22T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T15:00:27.000Z'],
  },
  'joseph-tomczuk': {
    1: ['JAX', 'P'],
    2: ['TB', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['PHI', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T20:07:38.000Z'],
  },
  'corey-cowell': {
    1: ['PIT', 'P'],
    2: ['TB', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['SEA', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['HOU', 'P', '2026-10-08T19:43:01.000Z'],
    6: ['IND', 'P', '2026-10-15T22:02:57.000Z'],
  },
  'melanie-moeller': {
    1: ['LAC', 'P'],
    2: ['PHI', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['SF', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['CIN', 'P', '2026-10-08T19:39:50.000Z'],
    6: ['NE', 'P', '2026-10-14T20:08:53.000Z'],
    7: ['HOU', 'P', '2026-10-22T18:06:04.000Z'],
    8: ['JAX', 'P', '2026-10-29T21:32:38.000Z'],
    9: ['CHI', 'P', '2026-11-05T14:55:55.000Z'],
    10: ['BUF', 'P', '2026-11-11T21:12:45.000Z'],
    11: ['KC', 'P', '2026-11-19T16:51:11.000Z'],
    12: ['DAL', 'P', '2026-11-24T18:48:17.000Z'],
  },
  'jason-snook': {
    1: ['JAX', 'P'],
    2: ['SF', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['DET', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T19:59:20.000Z'],
    6: ['LAR', 'P', '2026-10-15T18:42:04.000Z'],
    7: ['CAR', 'P', '2026-10-20T13:38:42.000Z'],
  },
  'matt-hadley': {
    1: ['GB', 'P'],
    2: ['SF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T15:52:57.000Z'],
    6: ['LAR', 'P', '2026-10-15T15:13:32.000Z'],
  },
  'mike-lancaster': {
    1: ['SEA', 'P'],
    2: ['SF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T17:45:05.000Z'],
    6: ['LAR', 'P', '2026-10-15T18:44:29.000Z'],
    7: ['HOU', 'P', '2026-10-22T18:22:16.000Z'],
  },
  'kc-walker': {
    1: ['JAX', 'P'],
    2: ['TB', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-22T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T22:19:50.000Z'],
    6: ['LAR', 'P', '2026-10-14T12:48:38.000Z'],
  },
  'paul-lim': {
    1: ['JAX', 'P'],
    2: ['TB', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['WAS', 'P', '2026-10-08T00:30:34.000Z'],
    6: ['LAR', 'P', '2026-10-15T14:03:10.000Z'],
  },
  'tony-canody': {
    1: ['LAC', 'P'],
    2: ['CLE', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-06T14:17:53.000Z'],
    6: ['LAR', 'P', '2026-10-13T13:56:00.000Z'],
  },
  // First player on the Cowboys.
  'joanna-moss': {
    1: ['DAL', 'P'],
    2: ['BUF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['SEA', 'P', '2026-09-23T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['HOU', 'P', '2026-10-08T18:54:51.000Z'],
    6: ['IND', 'P', '2026-10-14T13:33:18.000Z'],
  },
  'allison-petty': {
    1: ['DET', 'P'],
    2: ['BUF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['CIN', 'P', '2026-10-08T21:49:26.000Z'],
    6: ['IND', 'P', '2026-10-15T20:12:07.000Z'],
    7: ['NYJ', 'P', '2026-10-22T18:26:14.000Z'],
    8: ['GB', 'P', '2026-10-29T22:39:08.000Z'],
    9: ['SF', 'P', '2026-11-06T00:08:18.000Z'],
    10: ['JAX', 'P', '2026-11-12T02:36:58.000Z'],
    11: ['HOU', 'P', '2026-11-20T00:00:37.000Z'],
    12: ['DAL', 'P', '2026-11-25T20:26:32.000Z'],
  },
  'don-turner': {
    1: ['PIT', 'P'],
    2: ['BAL', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['SEA', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['DET', 'P', '2026-10-01T15:00:00.000Z'],
  },
  'cindy-mendoza': {
    1: ['JAX', 'P'],
    2: ['SF', 'P', '2026-09-15T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-23T15:00:00.000Z'],
    4: ['MIN', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['CIN', 'P', '2026-10-07T20:13:08.000Z'],
    6: ['NE', 'P', '2026-10-15T13:49:22.000Z'],
    7: ['HOU', 'P', '2026-10-22T17:59:20.000Z'],
    8: ['LAR', 'P', '2026-10-29T17:09:34.000Z'],
    9: ['DET', 'P', '2026-11-05T15:56:09.000Z'],
    10: ['SEA', 'P', '2026-11-11T18:05:29.000Z'],
    11: ['BUF', 'P', '2026-11-18T18:24:12.000Z'],
    12: ['NYG', 'P', '2026-11-25T19:15:42.000Z'],
    13: ['DEN', 'P', '2026-12-01T19:28:52.000Z'],
    14: ['CHI', 'P', '2026-12-09T21:58:17.000Z'],
  },
  'phyllis-collins': {
    1: ['SEA', 'P'],
    2: ['BUF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['GB', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['PIT', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T22:22:13.000Z'],
  },
  'wesley-childers': {
    1: ['DET', 'P'],
    2: ['SF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-08T19:38:22.000Z'],
  },
  'tina-bush': {
    1: ['DET', 'P'],
    2: null,
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BUF', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['NE', 'P', '2026-10-08T22:06:29.000Z'],
    6: ['LAR', 'P', '2026-10-15T21:40:19.000Z'],
  },
  // Seventh player on the Chargers. No week 2 pick was recorded by the lock.
  'craig-mowers': {
    1: ['LAC', 'P'],
    2: null,
    3: ['KC', 'P', '2026-09-22T15:00:00.000Z'],
    4: ['CHI', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-05T13:34:26.000Z'],
  },
  'zac-harlan': {
    1: ['LAC', 'P'],
    2: ['SF', 'P', '2026-09-17T15:00:00.000Z'],
    3: ['KC', 'P', '2026-09-24T15:00:00.000Z'],
    4: ['BAL', 'P', '2026-10-01T15:00:00.000Z'],
    5: ['DAL', 'P', '2026-10-07T11:34:29.000Z'],
    6: ['LAR', 'P', '2026-10-15T12:17:31.000Z'],
  },
}
