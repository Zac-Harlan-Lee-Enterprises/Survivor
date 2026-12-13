#!/usr/bin/env node
// Renders public/og-image.png (1200x630), the picture link previews show.
//
// Reproducible: `npm run og:render`. Uses sharp (already a dev dependency) to
// rasterise the SVG below, in the app's own palette (src/styles) and the
// header's gold shield.
//
// Privacy: the site is public and the league is private people. The image
// carries the league name and tagline only, never a member's name, nickname or
// photo (tests/unit/linkPreview.test.ts guards this).
//
// Fonts: text is rasterised with whatever the machine has, so the committed
// PNG is the artifact and re-rendering on another machine may differ slightly
// in letter shapes. Barlow Condensed is used when installed.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'

const OUT = resolve(process.cwd(), 'public/og-image.png')
const W = 1200
const H = 630
const DISPLAY = "'Barlow Condensed','Arial Narrow','Helvetica Neue',Arial,sans-serif"

// The lucide "Shield" the site header uses, scaled up; three lives as three pips.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="38%" r="70%">
      <stop offset="0" stop-color="#273052"/>
      <stop offset="0.55" stop-color="#131a2e"/>
      <stop offset="1" stop-color="#070b16"/>
    </radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fde68a"/>
      <stop offset="1" stop-color="#f59e0b"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="28" fill="none" stroke="#fbbf24" stroke-opacity="0.35" stroke-width="3"/>
  <g transform="translate(600 188) scale(7.5) translate(-12 -12)">
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" fill="#0b1020" stroke="url(#gold)" stroke-width="0.9" stroke-linejoin="round"/>
  </g>
  <g fill="#fbbf24">
    <circle cx="568" cy="192" r="10"/><circle cx="600" cy="192" r="10"/><circle cx="632" cy="192" r="10"/>
  </g>
  <text x="600" y="420" text-anchor="middle" font-family="${DISPLAY}" font-weight="800" font-size="104" textLength="1000" lengthAdjust="spacingAndGlyphs" fill="#f7f8fc">THE SUNDAY SURVIVORS</text>
  <text x="600" y="500" text-anchor="middle" font-family="${DISPLAY}" font-weight="600" font-size="46" textLength="760" lengthAdjust="spacingAndGlyphs" fill="#fbbf24">ONE PICK. THREE LIVES. NO MERCY.</text>
  <text x="600" y="560" text-anchor="middle" font-family="${DISPLAY}" font-weight="600" font-size="28" textLength="380" lengthAdjust="spacingAndGlyphs" fill="#7d86a6">NFL SURVIVOR LEAGUE</text>
</svg>`

mkdirSync(dirname(OUT), { recursive: true })
const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer()
writeFileSync(OUT, png)
console.log(`wrote ${OUT} (${W}x${H}, ${png.length} bytes)`)
