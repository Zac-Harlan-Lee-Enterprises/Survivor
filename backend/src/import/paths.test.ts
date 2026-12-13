import { describe, expect, it } from 'vitest'
import { isInside } from './paths'

describe('isInside', () => {
  it('treats a file whose name starts with two dots as inside the repository', () => {
    expect(isInside('/repo', '/repo/..emails.json')).toBe(true)
    expect(isInside('/repo', '/repo/sub/x.json')).toBe(true)
    expect(isInside('/repo', '/repo')).toBe(true)
  })
  it('treats siblings, parents and other trees as outside', () => {
    expect(isInside('/repo', '/repo-other/x.json')).toBe(false)
    expect(isInside('/repo', '/x.json')).toBe(false)
    expect(isInside('/repo/a', '/repo/x.json')).toBe(false)
    expect(isInside('/repo', '/repo/../etc/x.json')).toBe(false)
  })
})
