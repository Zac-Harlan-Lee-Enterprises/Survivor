import { readFileSync } from 'node:fs'

/**
 * The season as the fact tests see it: the seeded picks and schedule, plus every
 * final pinned from the ESPN scoreboard. Shared by leagueMessageFacts and
 * epitaphFacts so the note and the headstones are checked against one record.
 *
 * Read from disk rather than imported: tests/unit is compiled by
 * tsconfig.node.json, which does not include src.
 */
export interface Pick {
  playerId: string
  week: number
  teamId: string
  gameId: string
  submittedAt: string
}
export interface Game {
  id: string
  week: number
  homeTeamId: string
  awayTeamId: string
  kickoffAt: string
}
interface Season {
  picks: Pick[]
  games: Game[]
  profiles: { playerId: string; displayName: string }[]
  memberships: { playerId: string; role: string }[]
}

export const season = JSON.parse(
  readFileSync(new URL('../../src/data/demo/fixtures/demo-season.json', import.meta.url), 'utf8'),
) as Season

/**
 * Every week 1–7 final, as the ESPN scoreboard
 * reports them (site.api.espn.com, 2026 season type 2, weeks 1 to 4, read on
 * 2026-09-22, 2026-09-29 and 2026-10-05, Monday night's added on 2026-10-09; week 5 read 2026-10-13;
 * week 6 read 2026-10-20;
 * week 7 read 2026-10-26, before Monday night's DAL at PHI, which nobody picked;
 * week 8 read 2026-11-02, before Monday night's CHI at SEA, which nobody picked;
 * that game added 2026-11-08; week 9 read 2026-11-08, Sunday night's TB at CHI
 * once it went final, before Monday night's BUF at MIN, which nobody picked). The seed deliberately carries no results — the app fetches them
 * live — so the note's outcome claims are pinned here instead, keyed by the
 * seed's own game ids so a pick and its result cannot drift apart.
 *
 * `[away, home]` scores, in the same order as the game id reads.
 */
export const FINALS: Record<string, [number, number]> = {
  '2026-w01-NE-at-SEA': [10, 13],
  '2026-w01-SF-at-LAR': [27, 7],
  '2026-w01-TB-at-CIN': [27, 33],
  '2026-w01-NO-at-DET': [30, 31],
  '2026-w01-NYJ-at-TEN': [23, 10],
  '2026-w01-BAL-at-IND': [41, 23],
  '2026-w01-ATL-at-PIT': [13, 20],
  '2026-w01-CHI-at-CAR': [59, 37],
  '2026-w01-CLE-at-JAX': [10, 34],
  '2026-w01-BUF-at-HOU': [36, 31],
  '2026-w01-MIA-at-LV': [13, 27],
  '2026-w01-GB-at-MIN': [22, 39],
  '2026-w01-WAS-at-PHI': [22, 24],
  '2026-w01-ARI-at-LAC': [26, 14],
  '2026-w01-DAL-at-NYG': [20, 28],
  '2026-w01-DEN-at-KC': [10, 31],
  '2026-w02-DET-at-BUF': [31, 41],
  '2026-w02-CAR-at-ATL': [34, 3],
  '2026-w02-MIN-at-CHI': [9, 3],
  '2026-w02-PHI-at-TEN': [24, 20],
  '2026-w02-PIT-at-NE': [3, 20],
  '2026-w02-GB-at-NYJ': [20, 17],
  '2026-w02-CLE-at-TB': [23, 19],
  '2026-w02-NO-at-BAL': [24, 17],
  '2026-w02-CIN-at-HOU': [20, 6],
  '2026-w02-JAX-at-DEN': [13, 20],
  '2026-w02-LV-at-LAC': [26, 14],
  '2026-w02-WAS-at-DAL': [20, 37],
  '2026-w02-SEA-at-ARI': [31, 7],
  '2026-w02-MIA-at-SF': [13, 35],
  '2026-w02-IND-at-KC': [30, 33],
  '2026-w02-NYG-at-LAR': [6, 28],
  '2026-w03-ATL-at-GB': [35, 14],
  '2026-w03-LAC-at-BUF': [16, 24],
  '2026-w03-CAR-at-CLE': [18, 21],
  '2026-w03-NYJ-at-DET': [24, 31],
  '2026-w03-HOU-at-IND': [17, 19],
  '2026-w03-KC-at-MIA': [24, 10],
  '2026-w03-TEN-at-NYG': [7, 12],
  '2026-w03-CIN-at-PIT': [27, 30],
  '2026-w03-SEA-at-WAS': [31, 33],
  '2026-w03-NE-at-JAX': [6, 35],
  '2026-w03-ARI-at-SF': [30, 36],
  '2026-w03-MIN-at-TB': [23, 16],
  '2026-w03-BAL-at-DAL': [34, 31],
  '2026-w03-LV-at-NO': [35, 27],
  '2026-w03-LAR-at-DEN': [26, 30],
  '2026-w03-PHI-at-CHI': [7, 27],
  '2026-w04-PIT-at-CLE': [24, 27],
  '2026-w04-IND-at-WAS': [30, 13],
  '2026-w04-NE-at-BUF': [29, 26],
  '2026-w04-NYJ-at-CHI': [12, 23],
  '2026-w04-JAX-at-CIN': [22, 17],
  '2026-w04-ARI-at-NYG': [24, 36],
  '2026-w04-LAR-at-PHI': [24, 20],
  '2026-w04-GB-at-TB': [17, 14],
  '2026-w04-TEN-at-BAL': [18, 24],
  '2026-w04-DAL-at-HOU': [34, 30],
  '2026-w04-MIA-at-MIN': [10, 15],
  '2026-w04-KC-at-LV': [30, 27],
  '2026-w04-DEN-at-SF': [14, 24],
  '2026-w04-LAC-at-SEA': [23, 30],
  '2026-w04-DET-at-CAR': [26, 32],
  '2026-w04-ATL-at-NO': [45, 24],
  '2026-w05-TB-at-DAL': [24, 16],
  '2026-w05-PHI-at-JAX': [17, 19],
  '2026-w05-CHI-at-GB': [7, 31],
  '2026-w05-HOU-at-TEN': [26, 3],
  '2026-w05-CIN-at-MIA': [31, 24],
  '2026-w05-LV-at-NE': [17, 45],
  '2026-w05-MIN-at-NO': [23, 13],
  '2026-w05-CLE-at-NYJ': [12, 17],
  '2026-w05-IND-at-PIT': [22, 34],
  '2026-w05-NYG-at-WAS': [27, 27],
  '2026-w05-DEN-at-LAC': [23, 17],
  '2026-w05-DET-at-ARI': [45, 21],
  '2026-w05-SF-at-SEA': [32, 29],
  '2026-w05-BAL-at-ATL': [30, 23],
  '2026-w05-BUF-at-LAR': [37, 34],
  '2026-w06-SEA-at-DEN': [14, 17],
  '2026-w06-HOU-at-JAX': [34, 31],
  '2026-w06-CHI-at-ATL': [31, 23],
  '2026-w06-BAL-at-CLE': [10, 13],
  '2026-w06-TEN-at-IND': [26, 20],
  '2026-w06-NYJ-at-NE': [19, 26],
  '2026-w06-NO-at-NYG': [34, 27],
  '2026-w06-CAR-at-PHI': [25, 14],
  '2026-w06-PIT-at-TB': [26, 19],
  '2026-w06-ARI-at-LAR': [18, 16],
  '2026-w06-LAC-at-KC': [6, 22],
  '2026-w06-BUF-at-LV': [33, 30],
  '2026-w06-DAL-at-GB': [13, 23],
  '2026-w06-WAS-at-SF': [17, 23],
  '2026-w07-NE-at-CHI': [24, 30],
  '2026-w07-PIT-at-NO': [16, 10],
  '2026-w07-SF-at-ATL': [20, 29],
  '2026-w07-CLE-at-TEN': [27, 24],
  '2026-w07-IND-at-MIN': [10, 16],
  '2026-w07-MIA-at-NYJ': [28, 25],
  '2026-w07-TB-at-CAR': [43, 13],
  '2026-w07-CIN-at-BAL': [35, 13],
  '2026-w07-NYG-at-HOU': [27, 21],
  '2026-w07-DEN-at-ARI': [30, 16],
  '2026-w07-GB-at-DET': [17, 20],
  '2026-w07-LAR-at-LV': [35, 21],
  '2026-w07-KC-at-SEA': [3, 20],
  '2026-w08-CAR-at-GB': [19, 27],
  '2026-w08-BAL-at-BUF': [10, 36],
  '2026-w08-TEN-at-CIN': [36, 43],
  '2026-w08-ARI-at-DAL': [33, 30],
  '2026-w08-MIN-at-DET': [15, 19],
  '2026-w08-LV-at-NYJ': [38, 33],
  '2026-w08-CLE-at-PIT': [6, 27],
  '2026-w08-ATL-at-TB': [0, 16],
  '2026-w08-IND-at-JAX': [7, 42],
  '2026-w08-LAC-at-LAR': [9, 24],
  '2026-w08-KC-at-DEN': [24, 28],
  '2026-w08-NE-at-MIA': [24, 19],
  '2026-w08-PHI-at-WAS': [10, 27],
  '2026-w08-CHI-at-SEA': [34, 17],
  '2026-w09-JAX-at-BAL': [33, 10],
  '2026-w09-CIN-at-ATL': [34, 17],
  '2026-w09-DAL-at-IND': [27, 23],
  '2026-w09-NYJ-at-KC': [12, 35],
  '2026-w09-DET-at-MIA': [19, 9],
  '2026-w09-CLE-at-NO': [22, 23],
  '2026-w09-NYG-at-PHI': [19, 11],
  '2026-w09-LAR-at-WAS': [20, 13],
  '2026-w09-DEN-at-CAR': [26, 21],
  '2026-w09-HOU-at-LAC': [44, 22],
  '2026-w09-GB-at-NE': [45, 27],
  '2026-w09-LV-at-SF': [17, 38],
  '2026-w09-ARI-at-SEA': [3, 17],
  '2026-w09-TB-at-CHI': [24, 27],
  // Monday night, unpicked; pinned 2026-11-16 for Buffalo's record.
  '2026-w09-BUF-at-MIN': [23, 6],
  // Week 10, read 2026-11-16 (Monday night's LAC at BAL, unpicked, not yet played).
  '2026-w10-WAS-at-NYG': [24, 21],
  '2026-w10-NE-at-DET': [10, 35],
  '2026-w10-KC-at-ATL': [35, 13],
  '2026-w10-HOU-at-CLE': [24, 27],
  '2026-w10-MIN-at-GB': [30, 10],
  '2026-w10-JAX-at-TEN': [40, 23],
  '2026-w10-MIA-at-IND': [22, 24],
  '2026-w10-CAR-at-NO': [20, 17],
  '2026-w10-BUF-at-NYJ': [31, 12],
  '2026-w10-SEA-at-LV': [21, 13],
  '2026-w10-LAR-at-ARI': [34, 6],
  '2026-w10-SF-at-DAL': [46, 40],
  '2026-w10-PIT-at-CIN': [18, 38],
  // Week 10's Monday night, unpicked; pinned 2026-11-23.
  '2026-w10-LAC-at-BAL': [23, 20],
  // Week 11, read 2026-11-23 (Monday night's CIN at WAS, unpicked, not yet played).
  '2026-w11-IND-at-HOU': [3, 26],
  '2026-w11-MIA-at-BUF': [9, 26],
  '2026-w11-NO-at-CHI': [13, 21],
  '2026-w11-TEN-at-DAL': [30, 51],
  '2026-w11-TB-at-DET': [21, 31],
  '2026-w11-ARI-at-KC': [7, 34],
  '2026-w11-PIT-at-PHI': [16, 19],
  '2026-w11-BAL-at-CAR': [33, 35],
  '2026-w11-NYJ-at-LAC': [27, 24],
  '2026-w11-LV-at-DEN': [24, 38],
  '2026-w11-JAX-at-NYG': [18, 23],
  '2026-w11-MIN-at-SF': [10, 35],
  // Monday night's CIN at WAS, added 2026-12-01.
  '2026-w11-CIN-at-WAS': [20, 22],
  // Week 7's Monday night DAL at PHI, which nobody picked, added 2026-12-01.
  '2026-w07-DAL-at-PHI': [38, 21],
  // Week 12, read 2026-12-01: every game final.
  '2026-w12-GB-at-LAR': [13, 26],
  '2026-w12-CHI-at-DET': [39, 35],
  '2026-w12-PHI-at-DAL': [39, 38],
  '2026-w12-KC-at-BUF': [10, 13],
  '2026-w12-DEN-at-PIT': [5, 27],
  '2026-w12-NO-at-CIN': [9, 19],
  '2026-w12-NYG-at-IND': [34, 30],
  '2026-w12-NYJ-at-MIA': [23, 12],
  '2026-w12-ATL-at-MIN': [14, 28],
  '2026-w12-TEN-at-JAX': [20, 37],
  '2026-w12-BAL-at-HOU': [23, 26],
  '2026-w12-NE-at-LAC': [35, 10],
  '2026-w12-WAS-at-ARI': [27, 17],
  '2026-w12-SEA-at-SF': [17, 20],
  '2026-w12-LV-at-CLE': [16, 13],
  '2026-w12-CAR-at-TB': [38, 20],
  // Week 13, read 2026-12-07: every picked game final; DAL at SEA (Monday
  // night, picked by nobody) not yet played.
  '2026-w13-KC-at-LAR': [17, 10],
  '2026-w13-DET-at-ATL': [20, 12],
  '2026-w13-JAX-at-CHI': [9, 27],
  '2026-w13-CIN-at-CLE': [10, 27],
  '2026-w13-WAS-at-TEN': [20, 27],
  '2026-w13-GB-at-NO': [33, 20],
  '2026-w13-SF-at-NYG': [33, 23],
  '2026-w13-LAC-at-TB': [12, 20],
  '2026-w13-MIA-at-DEN': [10, 41],
  '2026-w13-PHI-at-ARI': [38, 39],
  '2026-w13-CAR-at-MIN': [17, 30],
  '2026-w13-BUF-at-NE': [24, 26],
  '2026-w13-HOU-at-PIT': [10, 13],
  // Week 14, read 2026-12-14: every picked game final; PIT at JAX (Monday
  // night, picked by nobody) not yet played.
  '2026-w14-MIN-at-NE': [10, 9],
  '2026-w14-ATL-at-CLE': [13, 27],
  '2026-w14-TEN-at-DET': [24, 31],
  '2026-w14-CHI-at-MIA': [29, 23],
  '2026-w14-DEN-at-NYJ': [24, 22],
  '2026-w14-IND-at-PHI': [27, 0],
  '2026-w14-HOU-at-WAS': [19, 22],
  '2026-w14-NO-at-CAR': [35, 52],
  '2026-w14-TB-at-BAL': [33, 32],
  '2026-w14-LAC-at-LV': [41, 18],
  '2026-w14-KC-at-CIN': [20, 30],
  '2026-w14-LAR-at-SF': [12, 27],
  '2026-w14-NYG-at-SEA': [10, 38],
  '2026-w14-BUF-at-GB': [40, 37],
}

/**
 * The scoring plays of the games a note or an epitaph tells the story of, as
 * the ESPN game summary lists them (site.api.espn.com summary, read
 * 2026-10-20): quarter, game clock, scoring team, the score after it
 * `[away, home]`, and ESPN's description.
 */
export type ScoringPlay = [
  quarter: number,
  clock: string,
  team: string,
  score: [number, number],
  text: string,
]
export const SCORING: Record<string, ScoringPlay[]> = {
  '2026-w06-ARI-at-LAR': [
    [1, '9:41', 'LAR', [0, 3], 'Blake Grupe 44 Yd Field Goal'],
    [1, '5:37', 'ARI', [3, 3], 'Chad Ryland 34 Yd Field Goal'],
    [2, '14:51', 'ARI', [6, 3], 'Chad Ryland 30 Yd Field Goal'],
    [
      2,
      '8:23',
      'LAR',
      [6, 9],
      'Blake Corum 15 Yd pass from Matthew Stafford (Two-Point Pass Conversion Failed)',
    ],
    [2, '0:46', 'ARI', [9, 9], 'Chad Ryland 22 Yd Field Goal'],
    [3, '6:25', 'ARI', [12, 9], 'Chad Ryland 38 Yd Field Goal'],
    [4, '9:28', 'ARI', [15, 9], 'Chad Ryland 27 Yd Field Goal'],
    [
      4,
      '0:47',
      'LAR',
      [15, 16],
      'Colby Parkinson 6 Yd pass from Matthew Stafford (Ethan Evans Kick)',
    ],
    [4, '0:00', 'ARI', [18, 16], 'Chad Ryland 43 Yd Field Goal'],
  ],
  '2026-w06-TEN-at-IND': [
    [2, '11:07', 'IND', [0, 7], 'Mo Alie-Cox 1 Yd pass from Daniel Jones (Spencer Shrader Kick)'],
    [2, '2:06', 'IND', [0, 10], 'Spencer Shrader 23 Yd Field Goal'],
    [2, '0:11', 'IND', [0, 13], 'Spencer Shrader 47 Yd Field Goal'],
    [3, '13:30', 'TEN', [3, 13], 'Joey Slye 29 Yd Field Goal'],
    [3, '3:21', 'TEN', [6, 13], 'Joey Slye 56 Yd Field Goal'],
    [4, '13:00', 'TEN', [13, 13], 'Carnell Tate 8 Yd pass from Cam Ward (Joey Slye Kick)'],
    [4, '10:17', 'TEN', [20, 13], 'Oluwafemi Oladejo 14 Yd return of blocked punt (J.Slye kick)'],
    [4, '5:32', 'IND', [20, 20], 'Jonathan Taylor 4 Yd Rush (Spencer Shrader Kick)'],
    [4, '2:03', 'TEN', [23, 20], 'Joey Slye 49 Yd Field Goal'],
    [4, '0:43', 'TEN', [26, 20], 'Joey Slye 44 Yd Field Goal'],
  ],
  '2026-w06-NYJ-at-NE': [
    [1, '8:17', 'NYJ', [3, 0], 'Jason Sanders 42 Yd Field Goal'],
    [1, '4:10', 'NE', [3, 7], 'Romeo Doubs 42 Yd pass from Drake Maye (Andy Borregales Kick)'],
    [2, '1:46', 'NE', [3, 10], 'Andy Borregales 32 Yd Field Goal'],
    [2, '0:14', 'NE', [3, 17], 'DeMario Douglas 9 Yd pass from Drake Maye (Andy Borregales Kick)'],
    [
      3,
      '10:24',
      'NYJ',
      [10, 17],
      'Omar Cooper Jr. 48 Yd pass from Geno Smith (Jason Sanders Kick)',
    ],
    [3, '4:46', 'NYJ', [13, 17], 'Jason Sanders 36 Yd Field Goal'],
    [
      4,
      '14:10',
      'NE',
      [13, 23],
      'Hunter Henry 7 Yd pass from Drake Maye (Andy Borregales PAT Failed)',
    ],
    [4, '7:20', 'NYJ', [16, 23], 'Jason Sanders 40 Yd Field Goal'],
    [4, '1:12', 'NE', [16, 26], 'Andy Borregales 27 Yd Field Goal'],
    [4, '0:32', 'NYJ', [19, 26], 'Jason Sanders 36 Yd Field Goal'],
  ],
  '2026-w07-NYG-at-HOU': [
    [1, '11:40', 'HOU', [0, 3], "Ka'imi Fairbairn 58 Yd Field Goal"],
    [1, '6:26', 'NYG', [7, 3], 'Tyrone Tracy Jr. 2 Yd Rush (Dominic Zvada Kick)'],
    [2, '9:03', 'HOU', [7, 6], "Ka'imi Fairbairn 57 Yd Field Goal"],
    [2, '3:32', 'NYG', [14, 6], 'Jameis Winston 1 Yd Rush (Dominic Zvada Kick)'],
    [
      2,
      '0:34',
      'HOU',
      [14, 14],
      'Marvin Harrison Jr. 6 Yd pass from C.J. Stroud (C.J. Stroud Pass to Cade Stover for Two-Point Conversion)',
    ],
    [4, '8:55', 'NYG', [21, 14], 'Cam Skattebo 16 Yd Rush (Dominic Zvada Kick)'],
    [
      4,
      '0:52',
      'HOU',
      [21, 21],
      "Xavier Hutchinson 3 Yd pass from C.J. Stroud (Ka'imi Fairbairn Kick)",
    ],
    [5, '7:25', 'NYG', [27, 21], 'Devin Singletary 30 Yd Rush'],
  ],
  '2026-w07-TB-at-CAR': [
    [1, '7:22', 'TB', [7, 0], 'Bucky Irving 4 Yd Rush (Chase McLaughlin Kick)'],
    [2, '14:12', 'TB', [10, 0], 'Chase McLaughlin 22 Yd Field Goal'],
    [2, '11:05', 'TB', [17, 0], 'Calijah Kancey 32 Yd Fumble Return (Chase McLaughlin Kick)'],
    [
      2,
      '9:09',
      'CAR',
      [17, 6],
      'Darren Waller 50 Yd pass from Bryce Young (Ryan Fitzgerald PAT blocked)',
    ],
    [2, '9:09', 'TB', [19, 6], 'Zyon McCollum Defensive PAT Conversion'],
    [2, '3:53', 'TB', [26, 6], 'Bucky Irving 1 Yd Rush (Chase McLaughlin Kick)'],
    [
      2,
      '0:04',
      'TB',
      [33, 6],
      'Tez Johnson 14 Yd pass from Baker Mayfield (Chase McLaughlin Kick)',
    ],
    [3, '6:30', 'TB', [36, 6], 'Chase McLaughlin 44 Yd Field Goal'],
    [4, '10:21', 'TB', [43, 6], 'Sean Tucker 46 Yd Rush (Chase McLaughlin Kick)'],
    [4, '5:28', 'CAR', [43, 13], 'Anthony Tyus III 12 Yd Rush (Ryan Fitzgerald Kick)'],
  ],
  '2026-w08-TEN-at-CIN': [
    [1, '10:52', 'TEN', [3, 0], 'Joey Slye 46 Yd Field Goal'],
    [1, '7:55', 'TEN', [10, 0], 'Tony Pollard 40 Yd Rush (Joey Slye Kick)'],
    [1, '2:14', 'TEN', [13, 0], 'Joey Slye 29 Yd Field Goal'],
    [2, '13:20', 'CIN', [13, 7], "Ja'Marr Chase 30 Yd pass from Joe Burrow (Evan McPherson Kick)"],
    [2, '0:20', 'CIN', [13, 14], 'Jack Endries 1 Yd pass from Joe Burrow (Evan McPherson Kick)'],
    [3, '12:25', 'CIN', [13, 21], 'Tee Higgins 17 Yd pass from Joe Burrow (Evan McPherson Kick)'],
    [3, '7:47', 'TEN', [21, 21], 'Tony Pollard 1 Yd Rush (Cam Ward Run for Two-Point Conversion)'],
    [3, '0:46', 'CIN', [21, 23], 'Demetrius Knight Jr. Safety'],
    [4, '11:29', 'TEN', [28, 23], 'Chimere Dike 11 Yd pass from Cam Ward (Joey Slye Kick)'],
    [
      4,
      '7:13',
      'CIN',
      [28, 29],
      'Mike Gesicki 25 Yd pass from Joe Burrow (Two-Point Pass Conversion Failed)',
    ],
    [
      4,
      '3:46',
      'TEN',
      [36, 29],
      "Wan'Dale Robinson 15 Yd pass from Cam Ward (Cam Ward Pass to Gunnar Helm for Two-Point Conversion)",
    ],
    [4, '1:17', 'CIN', [36, 36], 'Tee Higgins 18 Yd pass from Joe Burrow (Evan McPherson Kick)'],
    [5, '7:00', 'CIN', [36, 43], 'Joe Burrow 9 Yd Rush (Evan McPherson Kick)'],
  ],
  '2026-w08-LAC-at-LAR': [
    [1, '5:42', 'LAR', [0, 3], 'Brandon McManus 30 Yd Field Goal'],
    [1, '0:04', 'LAC', [3, 3], 'Cameron Dicker 34 Yd Field Goal'],
    [2, '10:06', 'LAC', [6, 3], 'Cameron Dicker 46 Yd Field Goal'],
    [2, '1:55', 'LAC', [9, 3], 'Cameron Dicker 41 Yd Field Goal'],
    [2, '0:19', 'LAR', [9, 10], 'Kyren Williams 1 Yd Rush (Brandon McManus Kick)'],
    [3, '10:42', 'LAR', [9, 17], 'Blake Corum 23 Yd Rush (Brandon McManus Kick)'],
    [
      3,
      '3:41',
      'LAR',
      [9, 24],
      'Puka Nacua 18 Yd pass from Matthew Stafford (Brandon McManus Kick)',
    ],
  ],
  '2026-w08-IND-at-JAX': [
    [
      1,
      '5:30',
      'JAX',
      [0, 7],
      'Brian Thomas Jr. 12 Yd pass from Trevor Lawrence (Cam Little Kick)',
    ],
    [
      2,
      '7:14',
      'JAX',
      [0, 14],
      'Nate Boerkircher 31 Yd pass from Trevor Lawrence (Cam Little Kick)',
    ],
    [2, '1:51', 'JAX', [0, 21], 'Bhayshul Tuten 39 Yd Rush (Cam Little Kick)'],
    [2, '0:10', 'JAX', [0, 28], 'Rayuan Lane III 92 Yd Interception Return (Cam Little Kick)'],
    [3, '9:08', 'JAX', [0, 35], 'Chris Rodriguez Jr. 28 Yd Rush (Cam Little Kick)'],
    [3, '3:59', 'IND', [7, 35], 'Josh Downs 6 Yd pass from Daniel Jones (Spencer Shrader Kick)'],
    [3, '0:00', 'JAX', [7, 42], 'Bhayshul Tuten 25 Yd pass from Trevor Lawrence (Cam Little Kick)'],
  ],
  '2026-w08-CAR-at-GB': [
    [1, '11:43', 'CAR', [3, 0], 'Ryan Fitzgerald 39 Yd Field Goal'],
    [1, '5:08', 'GB', [3, 6], 'Tucker Kraft 12 Yd pass from Jordan Love (Trey Smack PAT Failed)'],
    [2, '14:57', 'CAR', [10, 6], 'Chuba Hubbard 1 Yd Rush (Ryan Fitzgerald Kick)'],
    [2, '6:33', 'GB', [10, 13], 'Josh Jacobs 1 Yd Rush (Trey Smack Kick)'],
    [2, '1:46', 'GB', [10, 20], 'Matthew Golden 24 Yd pass from Jordan Love (Trey Smack Kick)'],
    [3, '7:30', 'GB', [10, 27], 'Josh Jacobs 4 Yd pass from Jordan Love (Trey Smack Kick)'],
    [3, '4:07', 'CAR', [13, 27], 'Ryan Fitzgerald 50 Yd Field Goal'],
    [
      4,
      '5:37',
      'CAR',
      [19, 27],
      'Jalen Coker 26 Yd pass from Bryce Young (Two-Point Pass Conversion Failed)',
    ],
  ],
  '2026-w08-MIN-at-DET': [
    [1, '2:18', 'DET', [0, 3], 'Jake Bates 25 Yd Field Goal'],
    [
      2,
      '14:25',
      'MIN',
      [7, 3],
      'Justin Jefferson 1 Yd pass from Kyler Murray (Will Reichard Kick)',
    ],
    [2, '0:02', 'DET', [7, 6], 'Jake Bates 37 Yd Field Goal'],
    [3, '4:40', 'DET', [7, 12], 'Jahmyr Gibbs 30 Yd Rush (Two-Point Run Conversion Failed)'],
    [
      4,
      '8:44',
      'MIN',
      [15, 12],
      'T.J. Hockenson 8 Yd pass from Kyler Murray (Kyler Murray Pass to Jordan Addison for Two-Point Conversion)',
    ],
    [4, '4:35', 'DET', [15, 19], 'Jameson Williams 7 Yd pass from Jared Goff (Jake Bates Kick)'],
  ],
  // Week 9, read 2026-11-08.
  '2026-w09-DET-at-MIA': [
    [1, '8:22', 'DET', [3, 0], 'Jake Bates 28 Yd Field Goal'],
    [1, '1:02', 'MIA', [3, 3], 'Zane Gonzalez 34 Yd Field Goal'],
    [2, '3:30', 'DET', [6, 3], 'Jake Bates 40 Yd Field Goal'],
    [3, '9:14', 'DET', [9, 3], 'Jake Bates 33 Yd Field Goal'],
    [3, '4:00', 'MIA', [9, 6], 'Zane Gonzalez 52 Yd Field Goal'],
    [3, '1:20', 'DET', [16, 6], 'Jahmyr Gibbs 8 Yd Rush (Jake Bates Kick)'],
    [4, '9:26', 'MIA', [16, 9], 'Zane Gonzalez 34 Yd Field Goal'],
    [4, '4:28', 'DET', [19, 9], 'Jake Bates 43 Yd Field Goal'],
  ],
  '2026-w09-TB-at-CHI': [
    [1, '9:38', 'CHI', [0, 7], 'Rome Odunze 9 Yd pass from Caleb Williams (Cairo Santos Kick)'],
    [
      1,
      '6:00',
      'CHI',
      [0, 14],
      'Luther Burden III 56 Yd pass from Caleb Williams (Cairo Santos Kick)',
    ],
    [2, '13:48', 'TB', [3, 14], 'Chase McLaughlin 27 Yd Field Goal'],
    [2, '3:02', 'CHI', [3, 17], 'Cairo Santos 25 Yd Field Goal'],
    [2, '0:00', 'TB', [6, 17], 'Chase McLaughlin 21 Yd Field Goal'],
    [3, '11:37', 'TB', [13, 17], 'Bucky Irving 2 Yd Rush (Chase McLaughlin Kick)'],
    [3, '3:39', 'CHI', [13, 24], 'Jaylon Johnson 67 Yd Interception Return (Cairo Santos Kick)'],
    [4, '11:24', 'TB', [16, 24], 'Chase McLaughlin 35 Yd Field Goal'],
    [
      4,
      '2:51',
      'TB',
      [24, 24],
      'Bucky Irving 6 Yd Rush (Baker Mayfield Run for Two-Point Conversion)',
    ],
    [4, '0:00', 'CHI', [24, 27], 'Cairo Santos 38 Yd Field Goal'],
  ],
  '2026-w09-LV-at-SF': [
    [1, '9:32', 'SF', [0, 7], 'Christian McCaffrey 1 Yd Rush (Eddy Pineiro Kick)'],
    [1, '1:52', 'SF', [0, 14], 'Brock Purdy 1 Yd Rush (Eddy Pineiro Kick)'],
    [2, '12:41', 'LV', [7, 14], 'Kirk Cousins 2 Yd Rush (Matt Gay Kick)'],
    [
      2,
      '5:15',
      'SF',
      [7, 21],
      'Christian McCaffrey 12 Yd pass from Brock Purdy (Eddy Pineiro Kick)',
    ],
    [2, '1:12', 'LV', [10, 21], 'Matt Gay 50 Yd Field Goal'],
    [3, '14:43', 'SF', [10, 28], 'Jaden Dugger 35 Yd Interception Return (Eddy Pineiro Kick)'],
    [3, '9:29', 'LV', [17, 28], 'Brock Bowers 21 Yd pass from Kirk Cousins (Matt Gay Kick)'],
    [3, '0:36', 'SF', [17, 35], 'Jordan Watkins 37 Yd pass from Brock Purdy (Eddy Pineiro Kick)'],
    [4, '5:21', 'SF', [17, 38], 'Eddy Pineiro 35 Yd Field Goal'],
  ],
  // Week 10, read 2026-11-16.
  '2026-w10-JAX-at-TEN': [
    [
      1,
      '9:33',
      'JAX',
      [7, 0],
      'Parker Washington 2 Yd pass from Trevor Lawrence (Cam Little Kick)',
    ],
    [1, '7:04', 'TEN', [7, 3], 'Joey Slye 53 Yd Field Goal'],
    [2, '12:54', 'JAX', [10, 3], 'Cam Little 46 Yd Field Goal'],
    [2, '7:54', 'JAX', [13, 3], 'Cam Little 48 Yd Field Goal'],
    [2, '5:06', 'TEN', [13, 10], 'Daniel Bellinger 2 Yd pass from Cam Ward (Joey Slye Kick)'],
    [2, '0:00', 'JAX', [16, 10], 'Cam Little 36 Yd Field Goal'],
    [3, '12:35', 'TEN', [16, 13], 'Joey Slye 54 Yd Field Goal'],
    [
      3,
      '6:28',
      'JAX',
      [23, 13],
      'Brenton Strange 3 Yd pass from Trevor Lawrence (Cam Little Kick)',
    ],
    [3, '2:13', 'TEN', [23, 16], 'Joey Slye 50 Yd Field Goal'],
    [4, '9:44', 'JAX', [30, 16], 'Josh Cameron 25 Yd pass from Trevor Lawrence (Cam Little Kick)'],
    [4, '8:21', 'TEN', [30, 23], 'Tony Pollard 32 Yd pass from Cam Ward (Joey Slye Kick)'],
    [4, '4:31', 'JAX', [33, 23], 'Cam Little 40 Yd Field Goal'],
    [4, '1:10', 'JAX', [40, 23], 'Bhayshul Tuten 6 Yd Rush (Cam Little Kick)'],
  ],
  '2026-w10-BUF-at-NYJ': [
    [1, '2:49', 'BUF', [7, 0], 'Josh Allen 1 Yd Run (Tyler Bass Kick)'],
    [2, '12:20', 'NYJ', [7, 3], 'Jason Sanders 41 Yd Field Goal'],
    [2, '6:53', 'BUF', [10, 3], 'Tyler Bass 37 Yd Field Goal'],
    [2, '0:12', 'NYJ', [10, 6], 'Jason Sanders 27 Yd Field Goal'],
    [3, '10:02', 'NYJ', [10, 9], 'Jason Sanders 22 Yd Field Goal'],
    [3, '8:02', 'BUF', [17, 9], 'Josh Allen 1 Yd Rush (Tyler Bass Kick)'],
    [3, '4:21', 'NYJ', [17, 12], 'Jason Sanders 48 Yd Field Goal'],
    [3, '3:42', 'BUF', [24, 12], 'DJ Moore 45 Yd pass from Josh Allen (Tyler Bass Kick)'],
    [4, '4:42', 'BUF', [31, 12], 'James Cook III 74 Yd Rush (Tyler Bass Kick)'],
  ],
  '2026-w10-SEA-at-LV': [
    [1, '7:41', 'LV', [0, 7], 'Fernando Mendoza 10 Yd Rush (Matt Gay Kick)'],
    [1, '2:32', 'SEA', [7, 7], 'Cooper Kupp 34 Yd pass from Drew Lock (Jason Myers Kick)'],
    [2, '11:13', 'LV', [7, 10], 'Matt Gay 34 Yd Field Goal'],
    [3, '9:28', 'SEA', [14, 10], 'Jadarian Price 12 Yd Rush (Jason Myers Kick)'],
    [3, '7:10', 'SEA', [21, 10], 'Jaxon Smith-Njigba 71 Yd pass from Drew Lock (Jason Myers Kick)'],
    [4, '2:04', 'LV', [21, 13], 'Matt Gay 43 Yd Field Goal'],
  ],
  // Week 11, read 2026-11-23.
  '2026-w11-IND-at-HOU': [
    [1, '10:43', 'IND', [3, 0], 'Spencer Shrader 34 Yd Field Goal'],
    [1, '2:14', 'HOU', [3, 7], "Nico Collins 42 Yd pass from C.J. Stroud (Ka'imi Fairbairn Kick)"],
    [
      2,
      '7:38',
      'HOU',
      [3, 14],
      "Kayshon Boutte 24 Yd pass from C.J. Stroud (Ka'imi Fairbairn Kick)",
    ],
    [2, '0:15', 'HOU', [3, 17], "Ka'imi Fairbairn 27 Yd Field Goal"],
    [
      3,
      '10:22',
      'HOU',
      [3, 19],
      'Daniel Jones Sacked by Will Anderson Jr. For 7 Yd Loss for Safety',
    ],
    [3, '4:19', 'HOU', [3, 26], "Marlin Klein 13 Yd pass from C.J. Stroud (Ka'imi Fairbairn Kick)"],
  ],
  '2026-w11-MIA-at-BUF': [
    [1, '11:04', 'BUF', [0, 3], 'Tyler Bass 43 Yd Field Goal'],
    [1, '5:27', 'BUF', [0, 6], 'Tyler Bass 54 Yd Field Goal'],
    [2, '13:23', 'BUF', [0, 13], 'DJ Moore 4 Yd pass from Josh Allen (Tyler Bass Kick)'],
    [2, '9:44', 'MIA', [3, 13], 'Daniel Carlson 52 Yd Field Goal'],
    [2, '3:48', 'BUF', [3, 20], 'James Cook III 1 Yd Rush (Tyler Bass Kick)'],
    [2, '1:14', 'MIA', [6, 20], 'Daniel Carlson 52 Yd Field Goal'],
    [3, '11:42', 'MIA', [9, 20], 'Daniel Carlson 27 Yd Field Goal'],
    [4, '14:56', 'BUF', [9, 23], 'Tyler Bass 40 Yd Field Goal'],
    [4, '1:57', 'BUF', [9, 26], 'Tyler Bass 28 Yd Field Goal'],
  ],
  '2026-w11-ARI-at-KC': [
    [1, '9:46', 'KC', [0, 7], 'Travis Kelce 8 Yd pass from Patrick Mahomes (Harrison Butker Kick)'],
    [1, '0:48', 'KC', [0, 14], 'Emmett Johnson 3 Yd Rush (Harrison Butker Kick)'],
    [2, '9:48', 'ARI', [7, 14], 'Simi Fehoko 2 Yd pass from Josh Johnson (Chad Ryland Kick)'],
    [2, '4:32', 'KC', [7, 17], 'Harrison Butker 40 Yd Field Goal'],
    [
      2,
      '1:54',
      'KC',
      [7, 24],
      'Travis Kelce 22 Yd pass from Patrick Mahomes (Harrison Butker Kick)',
    ],
    [2, '0:00', 'KC', [7, 27], 'Harrison Butker 44 Yd Field Goal'],
    [
      4,
      '14:54',
      'KC',
      [7, 34],
      'Xavier Worthy 18 Yd pass from Patrick Mahomes (Harrison Butker Kick)',
    ],
  ],
  // Week 12, read 2026-12-01.
  '2026-w12-PHI-at-DAL': [
    [1, '8:50', 'DAL', [0, 7], 'Javonte Williams 1 Yd Rush (Brandon Aubrey Kick)'],
    [
      1,
      '0:36',
      'DAL',
      [0, 14],
      'KaVontae Turpin 31 Yd pass from Dak Prescott (Brandon Aubrey Kick)',
    ],
    [2, '8:09', 'PHI', [3, 14], 'Jake Elliott 48 Yd Field Goal'],
    [2, '5:09', 'DAL', [3, 21], 'Javonte Williams 12 Yd Rush (Brandon Aubrey Kick)'],
    [2, '4:06', 'PHI', [10, 21], 'DeVonta Smith 50 Yd pass from Joe Milton (Jake Elliott Kick)'],
    [
      2,
      '0:04',
      'DAL',
      [10, 28],
      'Javonte Williams 12 Yd pass from Dak Prescott (Brandon Aubrey Kick)',
    ],
    [3, '3:35', 'DAL', [10, 31], 'Brandon Aubrey 59 Yd Field Goal'],
    [3, '0:15', 'PHI', [17, 31], 'DeVonta Smith 45 Yd pass from Joe Milton (Jake Elliott Kick)'],
    [
      4,
      '13:46',
      'PHI',
      [24, 31],
      'Kenny Moore II 3 Yd return of blocked punt. (Jake Elliott Kick)',
    ],
    [4, '10:11', 'DAL', [24, 38], 'Dak Prescott 14 Yd Rush (Brandon Aubrey Kick)'],
    [4, '9:09', 'PHI', [30, 38], 'Joe Milton 15 Yd Rush (Two-Point Pass Conversion Failed)'],
    [
      4,
      '2:10',
      'PHI',
      [36, 38],
      'Makai Lemon 24 Yd pass from Joe Milton (Two-Point Pass Conversion Failed)',
    ],
    [4, '0:02', 'PHI', [39, 38], 'Jake Elliott 59 Yd Field Goal'],
  ],
  '2026-w12-NYG-at-IND': [
    [1, '11:59', 'IND', [0, 7], 'Jonathan Taylor 30 Yd Rush (Spencer Shrader Kick)'],
    [1, '9:00', 'NYG', [3, 7], 'Dominic Zvada 31 Yd Field Goal'],
    [1, '1:12', 'NYG', [6, 7], 'Dominic Zvada 24 Yd Field Goal'],
    [
      2,
      '14:15',
      'NYG',
      [13, 7],
      'Malachi Fields 25 Yd pass from J.J. McCarthy (Dominic Zvada Kick)',
    ],
    [2, '10:27', 'IND', [13, 10], 'Spencer Shrader 49 Yd Field Goal'],
    [2, '8:52', 'NYG', [20, 10], 'Xavier Gipson 49 Yd Rush (Dominic Zvada Kick)'],
    [2, '4:53', 'IND', [20, 13], 'Spencer Shrader 38 Yd Field Goal'],
    [2, '2:17', 'IND', [20, 20], 'Jonathan Taylor 32 Yd Rush (Spencer Shrader Kick)'],
    [2, '0:02', 'IND', [20, 23], 'Spencer Shrader 44 Yd Field Goal'],
    [4, '13:53', 'IND', [20, 30], 'Anthony Richardson Sr. 1 Yd Rush (Spencer Shrader Kick)'],
    [4, '10:02', 'NYG', [27, 30], 'Jameis Winston 1 Yd Rush (Dominic Zvada Kick)'],
    [4, '6:48', 'NYG', [34, 30], 'Xavier Gipson 67 Yd Punt Return (Dominic Zvada Kick)'],
  ],
  '2026-w12-WAS-at-ARI': [
    [2, '10:25', 'WAS', [7, 0], 'Jacory Croskey-Merritt 5 Yd Rush (Drew Stevens Kick)'],
    [2, '7:04', 'ARI', [7, 7], 'Tyler Allgeier 13 Yd pass from Josh Johnson  (Chad Ryland Kick)'],
    [3, '1:23', 'WAS', [10, 7], 'Drew Stevens 52 Yd Field Goal'],
    [4, '7:26', 'WAS', [17, 7], 'Jacory Croskey-Merritt 2 Yd Rush (Drew Stevens Kick)'],
    [4, '7:15', 'WAS', [24, 7], 'Jordan Magee 24 Yd Fumble Return (Drew Stevens Kick)'],
    [4, '3:58', 'ARI', [24, 10], 'Chad Ryland 28 Yd Field Goal'],
    [4, '3:01', 'WAS', [27, 10], 'Drew Stevens 53 Yd Field Goal'],
    [4, '1:49', 'ARI', [27, 17], 'Trey McBride 6 Yd pass from Kedon Slovis (Chad Ryland Kick)'],
  ],
  '2026-w12-CHI-at-DET': [
    [1, '11:28', 'DET', [0, 3], 'Jake Bates 24 Yd Field Goal'],
    [2, '12:51', 'DET', [0, 10], 'Jahmyr Gibbs 1 Yd Rush (Jake Bates Kick)'],
    [2, '10:52', 'CHI', [3, 10], 'Cairo Santos 40 Yd Field Goal'],
    [2, '4:07', 'CHI', [10, 10], 'Kyle Monangai 1 Yd Rush (Cairo Santos Kick)'],
    [2, '1:13', 'DET', [10, 12], 'Team Safety'],
    [2, '0:06', 'DET', [10, 19], 'Sam LaPorta 11 Yd pass from Jared Goff (Jake Bates Kick)'],
    [3, '10:40', 'CHI', [17, 19], 'Kyle Monangai 2 Yd Rush (Cairo Santos Kick)'],
    [3, '5:45', 'DET', [17, 26], 'Jahmyr Gibbs 1 Yd Rush (Jake Bates Kick)'],
    [3, '3:09', 'CHI', [24, 26], "D'Andre Swift 30 Yd Rush (Cairo Santos Kick)"],
    [4, '14:57', 'DET', [24, 29], 'Jake Bates 40 Yd Field Goal'],
    [4, '8:20', 'DET', [24, 35], 'Jahmyr Gibbs 70 Yd Rush (Jake Bates PAT Failed)'],
    [
      4,
      '7:20',
      'CHI',
      [32, 35],
      'Rome Odunze 41 Yd pass from Caleb Williams (Caleb Williams Run for Two-Point Conversion)',
    ],
    [4, '0:03', 'CHI', [39, 35], 'Rome Odunze 6 Yd pass from Caleb Williams (Cairo Santos Kick)'],
  ],
  // Week 13, read 2026-12-07.
  '2026-w13-LAC-at-TB': [
    [1, '8:15', 'TB', [0, 3], 'Chase McLaughlin 49 Yd Field Goal'],
    [1, '3:55', 'LAC', [3, 3], 'Cameron Dicker 41 Yd Field Goal'],
    [2, '8:34', 'TB', [3, 6], 'Chase McLaughlin 48 Yd Field Goal'],
    [
      2,
      '0:35',
      'TB',
      [3, 13],
      'Bucky Irving 16 Yd pass from Baker Mayfield (Chase McLaughlin Kick)',
    ],
    [3, '7:16', 'LAC', [6, 13], 'Cameron Dicker 25 Yd Field Goal'],
    [4, '14:49', 'LAC', [9, 13], 'Cameron Dicker 34 Yd Field Goal'],
    [4, '6:50', 'TB', [9, 20], 'Baker Mayfield 1 Yd Rush (Chase McLaughlin Kick)'],
    [4, '3:32', 'LAC', [12, 20], 'Cameron Dicker 55 Yd Field Goal'],
  ],
  '2026-w13-MIA-at-DEN': [
    [1, '9:44', 'DEN', [0, 3], 'Wil Lutz 47 Yd Field Goal'],
    [1, '4:12', 'MIA', [3, 3], 'Daniel Carlson 41 Yd Field Goal'],
    [1, '0:15', 'DEN', [3, 6], 'Wil Lutz 52 Yd Field Goal'],
    [2, '11:14', 'DEN', [3, 13], 'Evan Engram 1 Yd Rush (Wil Lutz Kick)'],
    [2, '0:47', 'DEN', [3, 20], 'Pat Bryant 3 Yd pass from Bo Nix (Wil Lutz Kick)'],
    [3, '12:17', 'DEN', [3, 27], 'Pat Bryant 1 Yd pass from Bo Nix (Wil Lutz Kick)'],
    [3, '5:32', 'DEN', [3, 34], 'RJ Harvey 27 Yd pass from Bo Nix (Wil Lutz Kick)'],
    [4, '12:02', 'DEN', [3, 41], 'Jonah Coleman 3 Yd Rush (Wil Lutz Kick)'],
    [4, '7:50', 'MIA', [10, 41], 'Chris Bell 33 Yd pass from Kyle McCord (Daniel Carlson Kick)'],
  ],
  '2026-w13-PHI-at-ARI': [
    [1, '8:05', 'ARI', [0, 7], 'Tyler Allgeier 9 Yd Rush (Chad Ryland Kick)'],
    [1, '4:52', 'PHI', [7, 7], 'DeVonta Smith 14 Yd pass from Joe Milton III (Jake Elliott Kick)'],
    [1, '0:59', 'ARI', [7, 14], 'Trey McBride 29 Yd pass from Kedon Slovis (Chad Ryland Kick)'],
    [2, '10:45', 'PHI', [14, 14], 'Saquon Barkley 1 Yd Rush (Jake Elliott Kick)'],
    [2, '7:18', 'PHI', [21, 14], 'Saquon Barkley 40 Yd Rush (Jake Elliott Kick)'],
    [2, '5:57', 'PHI', [28, 14], 'Jalen Carter 17 Yd Interception Return (Jake Elliott Kick)'],
    [2, '0:15', 'ARI', [28, 17], 'Chad Ryland 30 Yd Field Goal'],
    [3, '8:50', 'ARI', [28, 20], 'Chad Ryland 49 Yd Field Goal'],
    [
      3,
      '4:57',
      'PHI',
      [35, 20],
      'Darius Cooper 21 Yd pass from Joe Milton III (Jake Elliott Kick)',
    ],
    [3, '1:41', 'ARI', [35, 27], 'Reggie Virgil 23 Yd pass from Kedon Slovis (Chad Ryland Kick)'],
    [4, '11:01', 'PHI', [38, 27], 'Jake Elliott 25 Yd Field Goal'],
    [4, '5:28', 'ARI', [38, 30], 'Chad Ryland 35 Yd Field Goal'],
    [
      4,
      '3:29',
      'ARI',
      [38, 36],
      'Reggie Virgil 91 Yd pass from Kedon Slovis (Two-Point Pass Conversion Failed)',
    ],
    [4, '1:12', 'ARI', [38, 39], 'Chad Ryland 32 Yd Field Goal'],
  ],
  // Week 14, read 2026-12-14.
  '2026-w14-CHI-at-MIA': [
    [1, '12:07', 'CHI', [3, 0], 'Cairo Santos 41 Yd Field Goal'],
    [1, '7:17', 'MIA', [3, 3], 'Daniel Carlson 26 Yd Field Goal'],
    [1, '4:36', 'CHI', [10, 3], 'Kalif Raymond 30 Yd pass from Caleb Williams (Cairo Santos Kick)'],
    [2, '12:30', 'CHI', [16, 3], 'Kyle Monangai 1 Yd Rush (Cairo Santos PAT Failed)'],
    [2, '3:43', 'MIA', [16, 10], 'Jaylen Wright 6 Yd Rush (Daniel Carlson Kick)'],
    [2, '1:14', 'CHI', [19, 10], 'Cairo Santos 43 Yd Field Goal'],
    [2, '0:00', 'MIA', [19, 13], 'Daniel Carlson 52 Yd Field Goal'],
    [
      3,
      '12:37',
      'CHI',
      [26, 13],
      'Luther Burden III 58 Yd pass from Caleb Williams (Cairo Santos Kick)',
    ],
    [3, '8:46', 'MIA', [26, 20], 'Caleb Douglas 17 Yd pass from Kyle McCord (Daniel Carlson Kick)'],
    [4, '3:20', 'CHI', [29, 20], 'Cairo Santos 40 Yd Field Goal'],
    [4, '1:13', 'MIA', [29, 23], 'Daniel Carlson 26 Yd Field Goal'],
  ],
  '2026-w14-TEN-at-DET': [
    [1, '3:29', 'DET', [0, 7], 'Jared Goff 1 Yd Rush (Jake Bates Kick)'],
    [2, '13:35', 'DET', [0, 14], 'Amon-Ra St. Brown 3 Yd pass from Jared Goff (Jake Bates Kick)'],
    [2, '5:48', 'TEN', [7, 14], 'Carnell Tate 3 Yd pass from Cam Ward (Joey Slye Kick)'],
    [2, '0:57', 'DET', [7, 17], 'Jake Bates 58 Yd Field Goal'],
    [2, '0:00', 'TEN', [10, 17], 'Joey Slye 31 Yd Field Goal'],
    [3, '9:37', 'DET', [10, 24], 'Jameson Williams 8 Yd pass from Jared Goff (Jake Bates Kick)'],
    [3, '4:17', 'DET', [10, 31], 'Jameson Williams 3 Yd Rush (Jake Bates Kick)'],
    [4, '9:33', 'TEN', [17, 31], 'Tony Pollard 4 Yd Rush (Joey Slye Kick)'],
    [4, '1:56', 'TEN', [24, 31], 'Tony Pollard 4 Yd pass from Cam Ward (Joey Slye Kick)'],
  ],
}

/** Turnovers each side committed (ESPN box score, read 2026-10-26), for the games a note uses. */
export const TURNOVERS: Record<string, Record<string, number>> = {
  // Week 12, read 2026-12-01.
  '2026-w12-WAS-at-ARI': { WAS: 1, ARI: 6 },
  '2026-w07-TB-at-CAR': { TB: 0, CAR: 4 },
  '2026-w07-SF-at-ATL': { SF: 4, ATL: 0 },
  // Week 8, read 2026-11-02.
  '2026-w08-TEN-at-CIN': { TEN: 2, CIN: 4 },
  // Week 9, read 2026-11-08.
  '2026-w09-LV-at-SF': { LV: 5, SF: 1 },
  '2026-w09-TB-at-CHI': { TB: 2, CHI: 5 },
}

/**
 * Single plays a note tells, from the ESPN play-by-play (read 2026-11-08):
 * quarter, game clock and ESPN's text. Only what a note uses.
 */
export const PLAYS: Record<string, [quarter: number, clock: string, text: string][]> = {
  '2026-w09-TB-at-CHI': [
    [
      4,
      '3:48',
      'C.Williams pass short left to L.Burden to CHI 19 for 4 yards (R.Bain; K.Scott). FUMBLES (R.Bain), RECOVERED by TB-I.Melifonwu at CHI 21.',
    ],
  ],
}

/**
 * Box-score lines from the same ESPN game summaries (team statistics and the
 * players' passing and kicking lines, read 2026-10-20), for the games the
 * notes tell the story of. Only what a note or an epitaph actually uses.
 */
export interface TeamBox {
  totalYards: number
  firstDowns: number
  passingYards: number
  /** Red-zone trips that ended in a touchdown, and trips. */
  redZone: [made: number, trips: number]
  /** Time of possession, "m:ss". */
  possession?: string
  /** Times its quarterback was sacked. */
  sacked?: number
}
export interface PlayerBox {
  team: string
  completions?: number
  attempts?: number
  passingYards?: number
  touchdowns?: number
  interceptions?: number
  fieldGoals?: [made: number, tried: number]
  longest?: number
  points?: number
}
export const BOX: Record<
  string,
  { teams: Record<string, TeamBox>; players: Record<string, PlayerBox> }
> = {
  '2026-w06-ARI-at-LAR': {
    teams: {
      ARI: { totalYards: 338, firstDowns: 22, passingYards: 218, redZone: [0, 5] },
      LAR: { totalYards: 286, firstDowns: 19, passingYards: 194, redZone: [2, 4] },
    },
    players: {
      'Jacoby Brissett': {
        team: 'ARI',
        completions: 24,
        attempts: 35,
        passingYards: 218,
        touchdowns: 0,
        interceptions: 1,
      },
      'Matthew Stafford': {
        team: 'LAR',
        completions: 25,
        attempts: 33,
        passingYards: 222,
        touchdowns: 2,
        interceptions: 0,
      },
      'Chad Ryland': { team: 'ARI', fieldGoals: [6, 6], longest: 43, points: 18 },
    },
  },
  '2026-w06-TEN-at-IND': {
    teams: {
      TEN: { totalYards: 186, firstDowns: 11, passingYards: 102, redZone: [1, 2] },
      IND: { totalYards: 399, firstDowns: 24, passingYards: 234, redZone: [2, 4] },
    },
    players: {
      'Cam Ward': {
        team: 'TEN',
        completions: 11,
        attempts: 22,
        passingYards: 102,
        touchdowns: 1,
        interceptions: 1,
      },
      'Daniel Jones': {
        team: 'IND',
        completions: 22,
        attempts: 42,
        passingYards: 269,
        touchdowns: 1,
        interceptions: 2,
      },
      'Joey Slye': { team: 'TEN', fieldGoals: [4, 4], longest: 56, points: 14 },
    },
  },
  // Week 9, read 2026-11-08.
  '2026-w09-TB-at-CHI': {
    teams: {
      TB: { totalYards: 352, firstDowns: 18, passingYards: 226, redZone: [2, 5] },
      CHI: { totalYards: 349, firstDowns: 15, passingYards: 277, redZone: [1, 4] },
    },
    players: {
      'Caleb Williams': {
        team: 'CHI',
        completions: 22,
        attempts: 37,
        passingYards: 279,
        touchdowns: 2,
        interceptions: 4,
      },
      'Cairo Santos': { team: 'CHI', fieldGoals: [2, 2], longest: 38, points: 9 },
    },
  },
  '2026-w09-DET-at-MIA': {
    teams: {
      DET: { totalYards: 270, firstDowns: 16, passingYards: 168, redZone: [1, 4] },
      MIA: { totalYards: 228, firstDowns: 12, passingYards: 151, redZone: [0, 3] },
    },
    players: {
      'Jake Bates': { team: 'DET', fieldGoals: [4, 4], longest: 43, points: 13 },
      'Zane Gonzalez': { team: 'MIA', fieldGoals: [3, 4], longest: 52, points: 9 },
    },
  },
  // Week 10, read 2026-11-16.
  '2026-w10-JAX-at-TEN': {
    teams: {
      JAX: {
        totalYards: 459,
        firstDowns: 27,
        passingYards: 336,
        redZone: [3, 5],
        possession: '38:10',
      },
      TEN: {
        totalYards: 327,
        firstDowns: 19,
        passingYards: 222,
        redZone: [1, 1],
        possession: '21:50',
      },
    },
    players: {
      'Joey Slye': { team: 'TEN', fieldGoals: [3, 3], longest: 54, points: 11 },
      'Cam Little': { team: 'JAX', fieldGoals: [4, 4], longest: 48, points: 16 },
    },
  },
  '2026-w10-BUF-at-NYJ': {
    teams: {
      BUF: { totalYards: 389, firstDowns: 19, passingYards: 188, redZone: [2, 3] },
      NYJ: { totalYards: 376, firstDowns: 19, passingYards: 267, redZone: [0, 2] },
    },
    players: {
      'Geno Smith': {
        team: 'NYJ',
        completions: 13,
        attempts: 21,
        passingYards: 148,
        touchdowns: 0,
        interceptions: 0,
      },
      'Cade Klubnik': {
        team: 'NYJ',
        completions: 11,
        attempts: 20,
        passingYards: 137,
        touchdowns: 0,
        interceptions: 1,
      },
      'Jason Sanders': { team: 'NYJ', fieldGoals: [4, 4], longest: 48, points: 12 },
    },
  },
  '2026-w10-SEA-at-LV': {
    teams: {
      SEA: { totalYards: 382, firstDowns: 17, passingYards: 232, redZone: [1, 2] },
      LV: { totalYards: 163, firstDowns: 12, passingYards: 98, redZone: [1, 3], sacked: 6 },
    },
    players: {
      'Fernando Mendoza': {
        team: 'LV',
        completions: 17,
        attempts: 29,
        passingYards: 143,
        touchdowns: 0,
        interceptions: 0,
      },
    },
  },
  // Week 11, read 2026-11-23.
  '2026-w11-MIA-at-BUF': {
    teams: {
      MIA: { totalYards: 185, firstDowns: 10, passingYards: 86, redZone: [0, 1] },
      BUF: { totalYards: 405, firstDowns: 25, passingYards: 310, redZone: [2, 5] },
    },
    players: {
      'Kyle McCord': {
        team: 'MIA',
        completions: 12,
        attempts: 33,
        passingYards: 102,
        touchdowns: 0,
        interceptions: 1,
      },
      'Josh Allen': {
        team: 'BUF',
        completions: 27,
        attempts: 45,
        passingYards: 304,
        touchdowns: 1,
        interceptions: 2,
      },
      'Tyler Bass': { team: 'BUF', fieldGoals: [4, 4], longest: 54, points: 14 },
    },
  },
}

export const gamesById = new Map(season.games.map((g) => [g.id, g]))
export const nameOf = (playerId: string) =>
  season.profiles.find((p) => p.playerId === playerId)?.displayName ?? playerId
export const picksIn = (week: number) => season.picks.filter((p) => p.week === week)
export const pickOf = (displayName: string, week: number) =>
  season.picks.find((p) => p.week === week && nameOf(p.playerId) === displayName) ?? null

/** The winning team, or null for a tie (which, by the league's rules, costs a life like a loss). */
export const winnerOf = (gameId: string): string | null => {
  const game = gamesById.get(gameId)
  const final = FINALS[gameId]
  if (!game || !final) throw new Error(`no final pinned for ${gameId}`)
  const [away, home] = final
  if (away === home) return null
  return away > home ? game.awayTeamId : game.homeTeamId
}
/** True when the pick cost a life: its team lost, or tied. */
export const lost = (p: Pick) => winnerOf(p.gameId) !== p.teamId

/** How many of the league picked a team in a week. */
export const crowd = (week: number, teamId: string) =>
  picksIn(week).filter((p) => p.teamId === teamId).length

/**
 * A team's record over the pinned finals, from the schedule: "4-1", or "1-3-1"
 * with a tie. Through week `through` when given (a record as it stood then).
 */
export const record = (teamId: string, through = Infinity) => {
  let wins = 0
  let losses = 0
  let ties = 0
  for (const [id] of Object.entries(FINALS)) {
    const g = gamesById.get(id)
    if (!g || g.week > through || (g.homeTeamId !== teamId && g.awayTeamId !== teamId)) continue
    const winner = winnerOf(id)
    if (winner === null) ties += 1
    else if (winner === teamId) wins += 1
    else losses += 1
  }
  return ties ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`
}

/**
 * Lives after `through`, from picks and the pinned finals: three, minus a life
 * per loss or silence, stopping at zero — the week that happens is the week
 * they went out, and later weeks ask nothing of them.
 */
export const livesAfter = (through: number) => {
  const byPlayer = new Map<string, number>()
  for (const profile of season.profiles) {
    let lives = 3
    for (let week = 1; week <= through && lives > 0; week++) {
      const pick = season.picks.find((p) => p.playerId === profile.playerId && p.week === week)
      if (!pick || lost(pick)) lives -= 1
    }
    byPlayer.set(profile.displayName, lives)
  }
  return byPlayer
}

/** Season point margin through a week: what each picked team won by, minus what it lost by. */
export const margin = (displayName: string, through: number) =>
  season.picks
    .filter((p) => nameOf(p.playerId) === displayName && p.week <= through)
    .reduce((sum, p) => {
      const game = gamesById.get(p.gameId)!
      const [away, home] = FINALS[p.gameId]!
      return sum + (game.homeTeamId === p.teamId ? home - away : away - home)
    }, 0)

/** Wins in a row ending at `through`, every one of them picked on the player's last life. */
export const lastLifeStreak = (displayName: string, through: number) => {
  let n = 0
  for (let w = through; w >= 1; w--) {
    const pick = pickOf(displayName, w)
    if (!pick || lost(pick) || livesAfter(w - 1).get(displayName) !== 1) break
    n += 1
  }
  return n
}

/** The week the pinned finals put a player out, or null while they live. */
export const eliminatedWeekOf = (playerId: string, through: number): number | null => {
  let lives = 3
  for (let week = 1; week <= through; week++) {
    const pick = season.picks.find((p) => p.playerId === playerId && p.week === week)
    if (!pick || lost(pick)) lives -= 1
    if (lives === 0) return week
  }
  return null
}

/**
 * The last week whose record is complete for the league's purposes: every game
 * somebody picked has its final pinned. A game nobody picked cannot move a
 * life, so it may still be unplayed.
 */
export const pinnedThrough = (() => {
  let week = 0
  for (;;) {
    const next = week + 1
    const picked = new Set(picksIn(next).map((p) => p.gameId))
    if (picked.size === 0 || ![...picked].every((id) => id in FINALS)) return week
    week = next
  }
})()
