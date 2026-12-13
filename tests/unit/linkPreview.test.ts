import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { basePathFromRepository } from '../../build/basePath'
import {
  LINK_PREVIEW,
  linkPreviewTags,
  renderMetaTags,
  resolveSiteOrigin,
  siteOriginFromRepository,
} from '../../build/linkPreview'
import fixture from '../../src/data/demo/fixtures/demo-season.json'

const ROOT = join(import.meta.dirname, '..', '..')
const REPOSITORY = 'Zac-Harlan-Lee-Enterprises/Survivor'
const ORIGIN = 'https://zac-harlan-lee-enterprises.github.io'

/** Every league member's name, and each word of it, as a leak detector. */
const memberTerms = (): string[] => {
  const terms = new Set<string>()
  for (const p of fixture.profiles) {
    terms.add(p.displayName.toLowerCase())
    for (const w of p.displayName.split(/\s+/)) if (w.length >= 3) terms.add(w.toLowerCase())
    terms.add(p.playerId.toLowerCase())
  }
  return [...terms]
}

describe('link preview tags (pure)', () => {
  it('builds the origin from the repository owner and ignores junk', () => {
    expect(siteOriginFromRepository(REPOSITORY)).toBe(ORIGIN)
    expect(siteOriginFromRepository(undefined)).toBe('')
    expect(siteOriginFromRepository('')).toBe('')
    expect(resolveSiteOrigin('https://example.org/some/path/')).toBe('https://example.org')
    expect(resolveSiteOrigin('javascript:alert(1)')).toBe('')
    expect(resolveSiteOrigin('not a url')).toBe('')
  })

  it('builds absolute URLs from the same base path the build uses', () => {
    const base = basePathFromRepository(REPOSITORY)
    const tags = Object.fromEntries(linkPreviewTags(ORIGIN, base).map((t) => [t.key, t.content]))
    expect(tags['og:url']).toBe(`${ORIGIN}/Survivor/`)
    expect(tags['og:image']).toBe(`${ORIGIN}/Survivor/og-image.png`)
    expect(tags['twitter:image']).toBe(tags['og:image'])
    expect(linkPreviewTags(ORIGIN, '/').find((t) => t.key === 'og:image')?.content).toBe(
      `${ORIGIN}/og-image.png`,
    )
  })

  it('leaves out absolute-URL tags rather than emitting relative ones when the origin is unknown', () => {
    const keys = linkPreviewTags('', '/Survivor/').map((t) => t.key)
    expect(keys).toContain('robots')
    expect(keys).not.toContain('og:image')
    expect(keys).not.toContain('og:url')
  })

  it('escapes attribute values', () => {
    expect(renderMetaTags([{ attr: 'name', key: 'x', content: 'a "b" <c> & d' }])).toBe(
      '<meta name="x" content="a &quot;b&quot; &lt;c&gt; &amp; d" />',
    )
  })
})

describe('the built pages (vite build under /Survivor/)', () => {
  let out: string
  let index: string
  let notFound: string

  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'survivor-og-'))
    execFileSync(
      process.execPath,
      [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', out, '--emptyOutDir'],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          GITHUB_REPOSITORY: REPOSITORY,
          VITE_BASE_PATH: '',
          VITE_SITE_URL: '',
          VITE_DATA_MODE: 'demo',
        },
        stdio: 'pipe',
      },
    )
    index = readFileSync(join(out, 'index.html'), 'utf8')
    notFound = readFileSync(join(out, '404.html'), 'utf8')
  }, 180_000)

  afterAll(() => rmSync(out, { recursive: true, force: true }))

  const meta = (html: string, key: string): string | undefined =>
    new RegExp(`<meta\\s+(?:name|property)="${key}"\\s+content="([^"]*)"`).exec(html)?.[1]

  it('index.html has a title, a description, Open Graph and Twitter card tags', () => {
    expect(index).toContain(`<title>${LINK_PREVIEW.title}</title>`)
    expect(meta(index, 'description')).toBe(LINK_PREVIEW.description)
    expect(meta(index, 'og:title')).toBe(LINK_PREVIEW.title)
    expect(meta(index, 'og:description')).toBe(LINK_PREVIEW.description)
    expect(meta(index, 'og:type')).toBe('website')
    expect(meta(index, 'og:url')).toBe(`${ORIGIN}/Survivor/`)
    expect(meta(index, 'og:image')).toBe(`${ORIGIN}/Survivor/og-image.png`)
    expect(meta(index, 'twitter:card')).toBe('summary_large_image')
    expect(meta(index, 'twitter:image')).toBe(`${ORIGIN}/Survivor/og-image.png`)
  })

  it('index.html and 404.html both ask crawlers not to index or follow', () => {
    expect(meta(index, 'robots')).toBe('noindex, nofollow, noimageindex')
    expect(meta(notFound, 'robots')).toBe('noindex, nofollow, noimageindex')
  })

  it('serves the preview image at the advertised path, 1200x630', async () => {
    const info = await sharp(join(out, 'og-image.png')).metadata()
    expect([info.width, info.height, info.format]).toEqual([1200, 630, 'png'])
  })

  it('no meta tag text, and no generator source, names a league member', () => {
    // URL-valued tags are skipped: the Pages host name itself comes from the
    // GitHub organisation (zac-harlan-...), which no tag text can change.
    const texts = (html: string) =>
      (html.match(/<meta[^>]*>/g) ?? [])
        .filter((tag) => !/content="https?:\/\//.test(tag))
        .join('\n')
        .toLowerCase()
    const haystacks = [
      texts(index),
      texts(notFound),
      readFileSync(join(ROOT, 'scripts/render-og-image.mjs'), 'utf8').toLowerCase(),
    ]
    for (const term of memberTerms()) {
      for (const h of haystacks) expect(h, `leaks "${term}"`).not.toContain(term)
    }
  })
})
