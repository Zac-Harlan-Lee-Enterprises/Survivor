import { describe, expect, it } from 'vitest'
import { batchGetAll, uniqueKeys } from './dynamo'

const key = (n: number) => ({ PK: `P${n}`, SK: 'S' })

describe('batchGetAll', () => {
  it('asks again for UnprocessedKeys instead of dropping rows', async () => {
    const calls: number[] = []
    const rows = await batchGetAll(
      async (keys) => {
        calls.push(keys.length)
        // First answer only half, returning the rest as unprocessed.
        if (calls.length === 1) return { items: keys.slice(0, 2), unprocessed: keys.slice(2) }
        return { items: keys, unprocessed: [] }
      },
      [key(1), key(2), key(3), key(4)],
      async () => {},
    )
    expect(rows.map((r) => r.PK)).toEqual(['P1', 'P2', 'P3', 'P4'])
    expect(calls).toEqual([4, 2])
  })

  it('splits into chunks of 100 and fails loudly if keys never clear', async () => {
    const sizes: number[] = []
    await batchGetAll(
      async (keys) => (sizes.push(keys.length), { items: [], unprocessed: [] }),
      Array.from({ length: 250 }, (_, i) => key(i)),
    )
    expect(sizes).toEqual([100, 100, 50])
    await expect(
      batchGetAll(
        async (keys) => ({ items: [], unprocessed: keys }),
        [key(1)],
        async () => {},
      ),
    ).rejects.toThrow(/unprocessed/)
  })
})

describe('uniqueKeys', () => {
  it('drops repeated keys, keeping order', () => {
    expect(uniqueKeys([key(1), key(2), key(1)]).map((k) => k.PK)).toEqual(['P1', 'P2'])
  })
})
