# GitHub Pages deployment

GitHub Pages is a static host: no Node, no server rendering, no API routes, no rewrite rules. This app is designed for that from the first commit.

## How the build adapts to the subpath

- `vite.config.ts` sets `base` from `VITE_BASE_PATH`, otherwise from `GITHUB_REPOSITORY` (`owner/Survivor` → `/Survivor/`, `owner/owner.github.io` → `/`). `build/basePath.ts` is unit-tested.
- Every asset URL in the built `index.html` is emitted under that base (for example `/Survivor/assets/...`). Runtime asset paths (headshots) use `import.meta.env.BASE_URL` via `AppConfig.basePath`.
- `build/githubPagesPlugin.ts` emits:
  - `404.html` with the base baked in — Pages serves it (HTTP 404) for any path that is not a file; it rewrites `/<base>/leaderboard?x=1` to `/<base>/?x=1#/leaderboard`.
  - `.nojekyll` so Pages serves every file verbatim.
- Routing is **hash-based** (`react-router` `HashRouter`), so refreshing `/Survivor/#/players/jane-doe` requests `/Survivor/` — always a real file.

## Link preview and search engines

`build/githubPagesPlugin.ts` also adds to the built `index.html` (via `build/linkPreview.ts`, pure and unit-tested):

- Open Graph and Twitter card tags (`og:title`, `og:description`, `og:type`, `og:url`, `og:image`, `twitter:card` = `summary_large_image`, ...). The absolute `og:url` and `og:image` are `<origin><base>...`: the base is the same one the rest of the build uses, the origin is `VITE_SITE_URL` or else `https://<owner>.github.io` from `GITHUB_REPOSITORY`. With neither (a local build) those absolute-URL tags are left out, since crawlers ignore relative ones.
- `<meta name="robots" content="noindex, nofollow, noimageindex">`, also in `404.html`. A `robots.txt` is **not** the mechanism: crawlers read it only at the host root (`https://<owner>.github.io/robots.txt`), which a project Pages site does not control, so a file under `/Survivor/` is ignored. The meta tag is. It asks well-behaved crawlers not to index; it does not make the site private.

**Known limit: this does not keep member photos out of search.** A meta tag on a page does not govern the image files themselves (`public/headshots`, `public/death`), which stay fetchable at their own URLs. GitHub Pages cannot send an `X-Robots-Tag` header, which is what would cover them, and the same photos are also in the public repository. `noimageindex` only asks crawlers not to index images found on our pages. Treat the photos as public. **Decision (ZT-8, 2026-12-15): the photos stay public as they are.** Survivor is an internal fun league and the owner chose no privacy hardening; the alternatives considered were a private repository (does not hide the public Pages site), moving the photos out and purging history (destructive), and replacing them with initials or avatars (the answer if a member objects).
- The preview image is `public/og-image.png` (1200x630), rendered by `npm run og:render` (`scripts/render-og-image.mjs`, using the existing `sharp`). It carries the league name, tagline and the header's shield only: no member's name, nickname or photo, and neither do any meta tags. The one unavoidable exception is the Pages host name in the URL tags, which comes from the GitHub organisation.

`tests/unit/linkPreview.test.ts` builds under `/Survivor/` and asserts all of this on the built `index.html` and `404.html`.

## Local verification identical to Pages

```bash
npm run build:e2e                       # builds with --base=/Survivor/ into dist-e2e
node scripts/serve-static.mjs --dir dist-e2e --base /Survivor/ --port 5892
```

`serve-static.mjs` behaves like Pages: files only under the base, `301` from `/Survivor` to `/Survivor/`, real `404` with `404.html` for anything else, **no SPA fallback**. `npm run test:e2e` builds and serves this way automatically; `tests/e2e/pages.spec.ts` asserts zero 404s on boot, nested-route refresh, clean-URL rewrite and the in-app Not Found page.

## The workflow

`.github/workflows/deploy-pages.yml` runs on pushes to `main` (and manual dispatch, pinned to `refs/heads/main`), validates, builds and deploys with `actions/deploy-pages`. Enable it once: **Settings → Pages → Source: GitHub Actions**. CI (`ci.yml`) runs on pull requests too; its job name `build-and-test` is the branch-protection required check.

Connected-mode configuration is passed as repository **variables** (not secrets) — every `VITE_*` value is public by construction.

## Cognito callback URLs

With hash routing the OIDC redirect URI is the base URL itself: `https://<owner>.github.io/<repo>/`. `oidc-client-ts` consumes `?code=&state=` on load (before the router mounts) and restores the hash the user started from. Register that URL (and `http://localhost:5891/` for development) in the Cognito app client — `infra/template.yaml` does so from `SiteOrigin` + `SiteBasePath`.
