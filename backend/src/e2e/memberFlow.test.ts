import { describe, expect, it } from 'vitest'
import { kickoffFor, scenario } from '@domain/testing/scenario'
import { createHttpClient, type HttpClient } from '../../../src/data/api/http'
import {
  createApiLeagueRepository,
  createApiPickRepository,
} from '../../../src/data/api/repositories'
import { createHarness, type Harness } from '../testing/harness'

/**
 * The whole member journey of connected mode, through the REAL browser
 * adapters (src/data/api) talking to the REAL router, rules and repository
 * (backend/src), with an in-memory table and a fixed server clock. Only two
 * things are stand-ins: the network (fetch is routed straight into the Lambda
 * handler, as API Gateway would) and Cognito (a bearer token maps to the claims
 * the JWT authorizer would pass on). Everything else is production code.
 */

const NOW = kickoffFor(2, -24) // Saturday before week 2
const SEASON = 'season-1'

const IDENTITIES: Record<string, { sub: string; email: string; verified?: boolean }> = {
  'id-token-unverified': { sub: 'sub-new', email: 'ann@example.com', verified: false },
  'id-token-cat': { sub: 'sub-cat', email: 'cat@example.com' },
  'id-token-ann': { sub: 'sub-ann', email: 'ann@example.com' },
  'id-token-bob': { sub: 'sub-bob', email: 'bob@example.com' },
  'id-token-out': { sub: 'sub-out', email: 'out@example.com' },
  'id-token-commish': { sub: 'sub-c', email: 'commish@example.com' },
}

function snapshot() {
  return scenario()
    .player('commish', { role: 'commissioner' })
    .players('ann', 'bob', 'cat')
    .player('out', { livesOverride: 1 })
    .game(1, 'GB', 'CHI', { final: 'CHI' })
    .game(1, 'KC', 'DEN', { final: 'DEN' })
    .game(2, 'KC', 'DEN', { kickoff: kickoffFor(2, 0) })
    .game(2, 'DAL', 'PHI', { kickoff: kickoffFor(2, 7) })
    .game(2, 'SF', 'SEA', { kickoff: kickoffFor(2, 7) })
    .game(2, 'GB', 'MIN', { kickoff: kickoffFor(2, 7) })
    .pick('ann', 1, 'GB')
    .pick('bob', 1, 'KC')
    .pick('out', 1, 'GB')
    .pick('commish', 1, 'KC')
    .pick('cat', 1, 'GB')
    .build()
}

function codes(r: { ok: boolean; violations?: { code: string }[] }): string[] {
  return (r.violations ?? []).map((v) => v.code)
}

function clientFor(h: Harness, token: string | null): HttpClient {
  const base = 'https://api.test'
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(url))
    const auth = new Headers(init?.headers).get('Authorization')
    const who = auth ? IDENTITIES[auth.replace(/^Bearer /, '')] : undefined
    // API Gateway rejects a missing/unknown token on the authenticated prefix.
    if (!u.pathname.startsWith('/public/') && !who)
      return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 })
    const res = await h.call(init?.method ?? 'GET', u.pathname, {
      sub: who?.sub,
      email: who?.email,
      emailVerified: who?.verified,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      query: Object.fromEntries(u.searchParams),
    })
    return new Response(res.body === null ? null : JSON.stringify(res.body), {
      status: res.status,
    })
  }) as typeof fetch
  return createHttpClient({ baseUrl: base, getAccessToken: async () => token, fetchImpl })
}

describe('connected mode: a member signs in and plays the week (browser adapters -> API)', () => {
  it('runs the whole journey', async () => {
    const h = await createHarness(snapshot(), NOW)
    const ann = clientFor(h, 'id-token-ann')
    const bob = clientFor(h, 'id-token-bob')
    const out = clientFor(h, 'id-token-out')
    const commish = clientFor(h, 'id-token-commish')
    const anon = clientFor(h, null)
    const annPicks = createApiPickRepository(ann)
    const read = (c: HttpClient) => createApiLeagueRepository(c)

    // Sign-in: each member resolves to their own player by their own account.
    const me = await ann.request<{ playerId: string; isCommissioner: boolean }>('/me')
    expect(me).toMatchObject({ playerId: 'ann', isCommissioner: false })
    expect((await bob.request<{ playerId: string }>('/me')).playerId).toBe('bob')
    expect((await commish.request<{ isCommissioner: boolean }>('/me')).isCommissioner).toBe(true)
    await expect(anon.request('/me')).rejects.toMatchObject({ status: 401 })
    // A first sign-in whose email Cognito has not verified links to nobody.
    await expect(clientFor(h, 'id-token-unverified').request('/me')).rejects.toMatchObject({
      status: 401,
    })

    // Enter a pick, then change it before the deadline.
    const first = await annPicks.submitPick({
      playerId: 'ann',
      seasonId: SEASON,
      week: 2,
      teamId: 'KC',
    })
    expect(first).toMatchObject({ ok: true, pick: { teamId: 'KC', version: 1, source: 'player' } })
    const changed = await annPicks.submitPick({
      playerId: 'ann',
      seasonId: SEASON,
      week: 2,
      teamId: 'DAL',
      expectedVersion: 1,
    })
    expect(changed).toMatchObject({ ok: true, pick: { teamId: 'DAL', version: 2 } })

    // Hidden from everyone else (another member, a visitor, even the commissioner).
    const weekTwo = (picks: { week: number }[]) => picks.filter((p) => p.week === 2)
    expect(weekTwo(await createApiPickRepository(ann).listPicks(SEASON))).toHaveLength(1)
    for (const c of [bob, anon, commish]) {
      expect(weekTwo(await createApiPickRepository(c).listPicks(SEASON))).toHaveLength(0)
    }
    const snap = await read(anon).getSeasonSnapshot(SEASON)
    expect(JSON.stringify(snap)).not.toContain('example.com') // no emails leave the API

    // A stale version is refused, naming the reason; cat's own pick is entered for later.
    const stale = await annPicks.submitPick({
      playerId: 'ann',
      seasonId: SEASON,
      week: 2,
      teamId: 'SF',
      expectedVersion: 1,
    })
    expect(stale).toMatchObject({ ok: false })
    expect(codes(stale)).toContain('VERSION_CONFLICT')
    const cat = clientFor(h, 'id-token-cat')
    expect(
      await createApiPickRepository(cat).submitPick({
        playerId: 'cat',
        seasonId: SEASON,
        week: 2,
        teamId: 'KC',
      }),
    ).toMatchObject({ ok: true, pick: { teamId: 'KC', version: 1 } })

    // Refused by the server: a team already used, a bye, an eliminated member.
    const used = await createApiPickRepository(bob).submitPick({
      playerId: 'bob',
      seasonId: SEASON,
      week: 2,
      teamId: 'KC',
    })
    expect(used).toMatchObject({ ok: false, violations: [{ code: 'TEAM_ALREADY_USED' }] })
    const bye = await annPicks.submitPick({
      playerId: 'ann',
      seasonId: SEASON,
      week: 2,
      teamId: 'MIA',
    })
    expect(bye).toMatchObject({ ok: false, violations: [{ code: 'TEAM_NOT_PLAYING' }] })
    const gone = await createApiPickRepository(out).submitPick({
      playerId: 'out',
      seasonId: SEASON,
      week: 2,
      teamId: 'SF',
    })
    expect(gone).toMatchObject({ ok: false, violations: [{ code: 'PLAYER_ELIMINATED' }] })

    // Past the deadline (server clock, not the browser's): refused for everyone.
    h.clock.now = new Date(kickoffFor(2, -4 / 60))
    const late = await createApiPickRepository(bob).submitPick({
      playerId: 'bob',
      seasonId: SEASON,
      week: 2,
      teamId: 'SF',
    })
    expect(late).toMatchObject({ ok: false, violations: [{ code: 'WEEK_LOCKED' }] })
    const lateChange = await annPicks.submitPick({
      playerId: 'ann',
      seasonId: SEASON,
      week: 2,
      teamId: 'SF',
      expectedVersion: 2,
    })
    expect(codes(lateChange)).toEqual(['WEEK_LOCKED'])

    // Once a game has kicked off: it cannot be picked, and a pick on it cannot be changed.
    h.clock.now = new Date(kickoffFor(2, 1))
    const started = await annPicks.submitPick({
      playerId: 'ann',
      seasonId: SEASON,
      week: 2,
      teamId: 'KC',
      expectedVersion: 2,
    })
    expect(codes(started)).toEqual(expect.arrayContaining(['GAME_STARTED', 'WEEK_LOCKED']))
    const stuck = await createApiPickRepository(cat).submitPick({
      playerId: 'cat',
      seasonId: SEASON,
      week: 2,
      teamId: 'SF',
      expectedVersion: 1,
    })
    expect(codes(stuck)).toEqual(expect.arrayContaining(['EXISTING_PICK_LOCKED', 'WEEK_LOCKED']))

    // After the deadline everyone's pick is visible (ann's and cat's).
    expect(weekTwo(await createApiPickRepository(bob).listPicks(SEASON))).toHaveLength(2)

    // Only the commissioner can correct, it is recorded with a reason, and audited.
    await expect(
      createApiPickRepository(ann).commissionerSetPick({
        seasonId: SEASON,
        playerId: 'bob',
        week: 2,
        teamId: 'SF',
        reason: 'x',
      }),
    ).rejects.toMatchObject({ status: 403 })
    const fixed = await createApiPickRepository(commish).commissionerSetPick({
      seasonId: SEASON,
      playerId: 'bob',
      week: 2,
      teamId: 'SF',
      reason: 'Bob told me before the deadline',
    })
    expect(fixed).toMatchObject({ teamId: 'SF', source: 'commissioner' })
    const overrides = await read(commish).listOverrides(SEASON)
    expect(overrides.at(-1)).toMatchObject({
      type: 'pick',
      reason: 'Bob told me before the deadline',
      actorPlayerId: 'commish',
    })
    const audit = await read(commish).listAuditEvents('league-1')
    expect(audit.map((a) => a.type)).toEqual(
      expect.arrayContaining(['pick.submitted', 'pick.changed', 'pick.overridden']),
    )
  })
})
