import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { describe, expect, it } from 'vitest'
import { SeasonSnapshotSchema, unlockedWeeks } from '../../src/domain'
import { findEarlyPickIdsInText } from '../../scripts/sealScan'

const fixturePath = resolve('src/data/demo/fixtures/demo-season.json')

describe('findEarlyPickIdsInText', () => {
  it('finds plain, single-quoted and backslash-escaped pick ids', () => {
    expect(findEarlyPickIdsInText('{id:"pick-ann-15",week:15}', [15])).toEqual(['pick-ann-15'])
    expect(findEarlyPickIdsInText("{id:'pick-ann-15'}", [15])).toEqual(['pick-ann-15'])
    expect(findEarlyPickIdsInText('JSON.parse("{\\"id\\":\\"pick-ann-15\\"}")', [15])).toEqual([
      'pick-ann-15',
    ])
  })
  it('finds a pick by its gameId even if the id is not in the usual form', () => {
    expect(findEarlyPickIdsInText('{"gameId":"2026-w15-GB-at-CHI","x":1}', [15])).toHaveLength(1)
    expect(findEarlyPickIdsInText('{\\"gameId\\":\\"2026-w15-GB-at-CHI\\"}', [15])).toHaveLength(1)
    expect(findEarlyPickIdsInText('{"id":"2026-w15-GB-at-CHI"}', [15])).toEqual([])
  })
  it('matches zero-padded game ids of weeks 1 to 9, and template literals', () => {
    expect(findEarlyPickIdsInText('{gameId:`2026-w05-GB-at-CHI`}', [5])).toHaveLength(1)
    expect(findEarlyPickIdsInText('{gameId:"2026-w01-NE-at-SEA"}', [1])).toHaveLength(1)
    expect(findEarlyPickIdsInText('{gameId:"2026-w10-NE-at-SEA"}', [1])).toEqual([])
    expect(findEarlyPickIdsInText('{gameId:"2026-w01-NE-at-SEA"}', [10])).toEqual([])
  })
  it('does not confuse week 1 with week 15', () => {
    expect(findEarlyPickIdsInText('pick-ann-15', [1])).toEqual([])
  })
})

/** Builds an entry with real vite (minified), returns all text it emitted. */
async function buildText(entrySource: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'seal-build-'))
  const entry = join(dir, 'entry.ts')
  writeFileSync(entry, entrySource)
  const outDir = join(dir, 'out')
  await build({
    configFile: false,
    logLevel: 'silent',
    root: dir,
    build: {
      outDir,
      emptyOutDir: true,
      minify: true,
      rollupOptions: { input: entry, output: { entryFileNames: 'a.js' } },
    },
  })
  return readdirSync(outDir)
    .map((f) => readFileSync(join(outDir, f), 'utf8'))
    .join('\n')
}

describe('a real vite build', () => {
  const snapshot = SeasonSnapshotSchema.parse(JSON.parse(readFileSync(fixturePath, 'utf8')))
  const open = [...unlockedWeeks(snapshot, new Date()).keys()]

  it('of the committed fixture holds no pick record of an open week', async () => {
    const text = await buildText(
      `import f from ${JSON.stringify(fixturePath)}\nconsole.log(f.picks.length)\n`,
    )
    expect(text.length).toBeGreaterThan(1000)
    expect(findEarlyPickIdsInText(text, open)).toEqual([])
  }, 120_000)

  it('is caught when a team-bearing week 15 pick is planted in the fixture, and for an escaped sample', async () => {
    const game = snapshot.games.find((g) => g.week === 15)!
    const planted = JSON.parse(readFileSync(fixturePath, 'utf8'))
    planted.picks.push({
      id: 'pick-planted-15',
      leagueId: 'demo-league',
      seasonId: 'demo-2026',
      playerId: 'planted',
      week: 15,
      teamId: game.homeTeamId,
      gameId: game.id,
      submittedAt: '2026-12-14T15:00:00.000Z',
      updatedAt: '2026-12-14T15:00:00.000Z',
      version: 1,
      source: 'commissioner',
    })
    const dir = mkdtempSync(join(tmpdir(), 'seal-fixture-'))
    const plantedFile = join(dir, 'planted.json')
    writeFileSync(plantedFile, JSON.stringify(planted))
    const text = await buildText(
      `import f from ${JSON.stringify(plantedFile)}\n` +
        `console.log(f.picks.length, JSON.parse("{\\"id\\":\\"pick-escaped-15\\"}"))\n`,
    )
    const hits = findEarlyPickIdsInText(text, [15])
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.join(' ')).toContain('pick-planted-15')
    expect(hits.join(' ')).toContain('pick-escaped-15')
  }, 120_000)

  it('catches an odd-id pick (id not pick-<player>-<week>) of an open week, by its gameId', async () => {
    for (const week of [15, 5]) {
      const game = snapshot.games.find((g) => g.week === week)!
      const planted = JSON.parse(readFileSync(fixturePath, 'utf8'))
      planted.picks.push({
        id: 'zz-odd-id',
        leagueId: 'demo-league',
        seasonId: 'demo-2026',
        playerId: 'planted',
        week,
        teamId: game.homeTeamId,
        gameId: game.id,
        submittedAt: '2026-12-14T15:00:00.000Z',
        updatedAt: '2026-12-14T15:00:00.000Z',
        version: 1,
        source: 'commissioner',
      })
      const dir = mkdtempSync(join(tmpdir(), 'seal-odd-'))
      const file = join(dir, 'planted.json')
      writeFileSync(file, JSON.stringify(planted))
      const text = await buildText(
        `import f from ${JSON.stringify(file)}\nconsole.log(f.picks.length)\n`,
      )
      // The planted pick must be the only reason for a hit (week 5 is locked in the real fixture).
      const plantedHits = findEarlyPickIdsInText(text, [week])
      const cleanHits = findEarlyPickIdsInText(
        await buildText(
          `import f from ${JSON.stringify(fixturePath)}\nconsole.log(f.picks.length)\n`,
        ),
        [week],
      )
      expect(plantedHits.length).toBeGreaterThan(cleanHits.length)
    }
  }, 180_000)
})
