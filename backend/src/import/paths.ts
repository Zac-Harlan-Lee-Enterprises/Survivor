import { isAbsolute, relative, resolve } from 'node:path'

/**
 * True when `target` is the root itself or lies under it. Decided on the
 * relative path's FIRST SEGMENT being exactly "..", so a file called
 * "..emails.json" inside the repository is correctly inside, and a path on
 * another drive or another tree is outside.
 */
export function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  if (rel === '') return true
  if (isAbsolute(rel)) return false
  const first = rel.split(/[\\/]/)[0]
  return first !== '..'
}
