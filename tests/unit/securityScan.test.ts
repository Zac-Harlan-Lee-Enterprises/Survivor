// ZT-16. The security scan proposed in docs/proposals/security-scan.yml (moved to .github/workflows/ by a human,
// with a SECURITY-REVIEW trailer) and the osv-scanner.toml it reads. Once the workflow is in .github/workflows,
// these tests read it there instead.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const root = join(__dirname, '..', '..')
const live = join(root, '.github', 'workflows', 'security-scan.yml')
const proposed = join(root, 'docs', 'proposals', 'security-scan.yml')
const path = existsSync(live) ? live : proposed
const text = readFileSync(path, 'utf8')
type Job = {
  permissions?: Record<string, string>
  env?: Record<string, string>
  steps: { uses?: string; run?: string }[]
}
const wf = parse(text) as {
  on: Record<string, unknown>
  permissions: Record<string, string>
  jobs: Record<string, Job>
}
const job = (name: string): Job => {
  const j = wf.jobs[name]
  if (!j) throw new Error(`no ${name} job`)
  return j
}

describe('security scan workflow', () => {
  it('runs on every pull request and every push to main', () => {
    expect(wf.on).toHaveProperty('pull_request')
    expect(wf.on.push).toEqual({ branches: ['main'] })
  })

  it('reads only by default; only the report job may write check runs', () => {
    expect(wf.permissions).toEqual({ contents: 'read' })
    for (const [name, job] of Object.entries(wf.jobs)) {
      if (name === 'report') expect(job.permissions).toEqual({ checks: 'write', contents: 'read' })
      else expect(job.permissions).toBeUndefined()
    }
  })

  it('pins every action to a full commit sha', () => {
    const uses = Object.values(wf.jobs).flatMap((j) =>
      j.steps.map((s) => s.uses).filter(Boolean),
    ) as string[]
    expect(uses.length).toBeGreaterThan(0)
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}$/)
  })

  it('verifies each scanner binary against a pinned sha-256 before running it', () => {
    expect(job('gitleaks').env?.GITLEAKS_SHA256).toMatch(/^[0-9a-f]{64}$/)
    expect(job('osv-scanner').env?.OSV_SCANNER_SHA256).toMatch(/^[0-9a-f]{64}$/)
    expect(text.match(/sha256sum --check --strict/g)).toHaveLength(2)
  })

  it('never lets a secret value reach a log, results file or check run', () => {
    const scan = job('gitleaks')
      .steps.map((s) => s.run ?? '')
      .join('\n')
    expect(scan).toMatch(/gitleaks" git --redact/)
    // The reduced results keep rule, file, line and commit only.
    expect(scan).toContain('{rule: .RuleID, file: .File, line: .StartLine, commit: .Commit}')
    expect(scan).toContain('rm -f "$raw"')
    expect(scan).not.toMatch(/\.Secret|\.Match|\.Author|\.Email/)
  })

  it('does not use the licensed gitleaks action', () => {
    const uses = Object.values(wf.jobs).flatMap((j) => j.steps.map((s) => s.uses ?? ''))
    expect(uses.filter((u) => u.startsWith('gitleaks/'))).toEqual([])
  })

  it('scans the committed package-lock.json with the repository osv-scanner.toml', () => {
    const osv = job('osv-scanner')
      .steps.map((s) => s.run ?? '')
      .join('\n')
    expect(osv).toContain('--config osv-scanner.toml --lockfile package-lock.json')
    expect(existsSync(join(root, 'osv-scanner.toml'))).toBe(true)
  })

  it('scans merge commits and a push whose previous sha cannot be read', () => {
    const scan = job('gitleaks')
      .steps.map((s) => s.run ?? '')
      .join('\n')
    expect(scan).toContain('--remerge-diff')
    expect(scan).not.toContain('--no-merges')
    expect(scan).not.toContain('~1')
    expect(scan).toContain('--ignore-gitleaks-allow')
    expect(scan).toContain('git show "$base_rev:.gitleaks.toml"')
  })

  it('discards the scanner log, which names the commit author', () => {
    const scan = job('gitleaks')
      .steps.map((s) => s.run ?? '')
      .join('\n')
    const osv = job('osv-scanner')
      .steps.map((s) => s.run ?? '')
      .join('\n')
    expect(scan).toContain('>"$RUNNER_TEMP/gitleaks.stdout"')
    expect(scan).toContain('rm -f "$RUNNER_TEMP/gitleaks.stdout" "$RUNNER_TEMP/gitleaks.stderr"')
    expect(scan).not.toMatch(/cat[^\n]*gitleaks\.std/)
    expect(osv).toContain('>"$RUNNER_TEMP/osv.stdout"')
    expect(osv).toContain('rm -f "$RUNNER_TEMP/osv.stdout" "$RUNNER_TEMP/osv.stderr"')
    expect(osv).not.toMatch(/cat[^\n]*osv\.std/)
  })
})

describe('osv-scanner.toml', () => {
  it('ignores a vulnerability only with a reason and an end date', () => {
    const toml = readFileSync(join(root, 'osv-scanner.toml'), 'utf8')
    const entries = toml.split(/^\[\[IgnoredVulns\]\]\s*$/m).slice(1)
    for (const e of entries) {
      expect(e).toMatch(/^id = "/m)
      expect(e).toMatch(/^ignoreUntil = \d{4}-\d{2}-\d{2}/m)
      expect(e).toMatch(/^reason = ".{10,}"/m)
    }
  })
})

describe('locked packages', () => {
  it('keeps every parse5 past GHSA-wp8c-jm64-5g84 (7.0.0 - 8.1.0)', () => {
    const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version: string }>
    }
    const versions = Object.entries(lock.packages)
      .filter(([name]) => name.endsWith('node_modules/parse5'))
      .map(([, p]) => p.version)
    for (const v of versions) {
      const [major = 0, minor = 0, patch = 0] = v.split('.').map(Number)
      const affected = major === 7 || (major === 8 && (minor === 0 || (minor === 1 && patch === 0)))
      expect(affected, `parse5@${v}`).toBe(false)
    }
  })
})
