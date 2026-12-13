import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { linkPreviewTags, renderMetaTags } from './linkPreview.ts'

/**
 * Emits a 404.html whose redirect logic knows the exact base path the bundle
 * was built for, plus a .nojekyll marker so GitHub Pages serves every asset
 * (Jekyll would otherwise ignore files/folders starting with an underscore).
 * It also adds the link-preview and robots tags to index.html.
 */
export function githubPagesPlugin(options: { siteOrigin?: string } = {}): Plugin {
  const siteOrigin = options.siteOrigin ?? ''
  let base = '/'
  return {
    name: 'survivor:github-pages',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    // Link-preview (Open Graph / Twitter) and robots tags, built from the same
    // base the bundle uses. Applies to `vite build` only, never the dev server.
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `    ${renderMetaTags(linkPreviewTags(siteOrigin, base))}\n  </head>`,
      )
    },
    generateBundle() {
      const template = readFileSync(
        fileURLToPath(new URL('./404.template.html', import.meta.url)),
        'utf8',
      )
      this.emitFile({
        type: 'asset',
        fileName: '404.html',
        source: template.replaceAll('__BASE__', base),
      })
      this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' })
    },
  }
}
