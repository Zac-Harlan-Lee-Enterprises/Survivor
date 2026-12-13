/**
 * The link-preview and search-engine tags for the published pages.
 *
 * Pure, so it is unit-tested without Vite. Absolute URLs (og:url, og:image)
 * are built from the same base path the rest of the build uses (see
 * basePath.ts) plus a site origin; nothing here is hard-coded to a repository.
 *
 * Privacy: this is a league of private individuals on a PUBLIC site. The
 * preview names the league only, never a member, and the image
 * (scripts/render-og-image.mjs) carries no photo or name either.
 */

export const LINK_PREVIEW = {
  title: 'The Sunday Survivors · NFL Survivor League',
  description: 'NFL Survivor League: one pick. Three lives. No mercy.',
  imageAlt: 'The Sunday Survivors. One pick. Three lives. No mercy.',
  imagePath: 'og-image.png',
  imageWidth: 1200,
  imageHeight: 630,
} as const

/**
 * GitHub Pages origin for a repository ("owner/repo"): https://<owner>.github.io.
 * Pages lower-cases the owner in the host name. Returns '' when unknown.
 */
export function siteOriginFromRepository(repository: string | undefined | null): string {
  const owner = (repository ?? '').split('/')[0]?.trim().toLowerCase() ?? ''
  return /^[a-z0-9-]+$/.test(owner) ? `https://${owner}.github.io` : ''
}

/** Normalises an explicit origin (VITE_SITE_URL): no path, no trailing slash. */
export function resolveSiteOrigin(raw: string | undefined | null): string {
  const value = (raw ?? '').trim()
  if (!value) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : ''
  } catch {
    return ''
  }
}

const escapeAttr = (s: string): string =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

export interface MetaTag {
  readonly attr: 'name' | 'property'
  readonly key: string
  readonly content: string
}

/**
 * Every tag to add to index.html. `origin` is the site origin ('' when
 * unknown, e.g. a local build): without it the absolute-URL tags (og:url,
 * og:image, twitter:image) are left out rather than emitted relative, because
 * link-preview crawlers ignore relative URLs.
 */
export function linkPreviewTags(origin: string, base: string): MetaTag[] {
  const p = LINK_PREVIEW
  const tags: MetaTag[] = [
    // Project Pages sites cannot serve a robots.txt at the host root, so this
    // tag is the mechanism that asks crawlers not to index or follow.
    { attr: 'name', key: 'robots', content: 'noindex, nofollow, noimageindex' },
    { attr: 'property', key: 'og:type', content: 'website' },
    { attr: 'property', key: 'og:title', content: p.title },
    { attr: 'property', key: 'og:description', content: p.description },
    { attr: 'name', key: 'twitter:card', content: 'summary_large_image' },
    { attr: 'name', key: 'twitter:title', content: p.title },
    { attr: 'name', key: 'twitter:description', content: p.description },
  ]
  if (origin) {
    const image = `${origin}${base}${p.imagePath}`
    tags.push(
      { attr: 'property', key: 'og:url', content: `${origin}${base}` },
      { attr: 'property', key: 'og:image', content: image },
      { attr: 'property', key: 'og:image:width', content: String(p.imageWidth) },
      { attr: 'property', key: 'og:image:height', content: String(p.imageHeight) },
      { attr: 'property', key: 'og:image:alt', content: p.imageAlt },
      { attr: 'name', key: 'twitter:image', content: image },
      { attr: 'name', key: 'twitter:image:alt', content: p.imageAlt },
    )
  }
  return tags
}

export function renderMetaTags(tags: readonly MetaTag[]): string {
  return tags
    .map((t) => `<meta ${t.attr}="${t.key}" content="${escapeAttr(t.content)}" />`)
    .join('\n    ')
}
