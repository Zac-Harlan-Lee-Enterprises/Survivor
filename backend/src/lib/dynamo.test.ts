import { describe, expect, it } from 'vitest'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoStore, batchGetAll, uniqueKeys } from './dynamo'
import { ConditionFailed } from './store'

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

describe('DynamoStore.put with unlessExists (a transaction)', () => {
  const storeThrowing = (err: unknown) => {
    const store = new DynamoStore('table', new DynamoDBClient({ region: 'us-east-1' }))
    ;(store as unknown as { doc: { send: () => Promise<never> } }).doc = {
      send: async () => {
        throw err
      },
    }
    return store
  }
  const item = { PK: 'SEASON#s', SK: 'PICK#a#01' }
  const guard = { PK: 'SEASON#s', SK: 'PICKDEL#a#01' }
  const cancelled = (...codes: string[]) =>
    Object.assign(new Error('cancelled'), {
      name: 'TransactionCanceledException',
      CancellationReasons: codes.map((Code) => ({ Code })),
    })

  it('sends one transaction: a ConditionCheck on the guard key and the Put with its own condition', async () => {
    const sent: Array<{ name: string; input: Record<string, unknown> }> = []
    const store = new DynamoStore('table', new DynamoDBClient({ region: 'us-east-1' }))
    ;(store as unknown as { doc: unknown }).doc = {
      send: async (c: { constructor: { name: string }; input: Record<string, unknown> }) => {
        sent.push({ name: c.constructor.name, input: c.input })
        return {}
      },
    }
    await store.put(item, { ifNotExists: true, unlessExists: guard })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.name).toBe('TransactWriteCommand')
    const [check, put] = sent[0]!.input.TransactItems as Array<Record<string, any>> // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(check!.ConditionCheck).toMatchObject({
      TableName: 'table',
      Key: guard,
      ConditionExpression: 'attribute_not_exists(PK)',
    })
    expect(put!.Put).toMatchObject({
      TableName: 'table',
      Item: item,
      ConditionExpression: 'attribute_not_exists(PK)',
    })
  })

  it('reports ConditionFailed when a condition was false', async () => {
    const store = storeThrowing(cancelled('None', 'ConditionalCheckFailed'))
    await expect(
      store.put(item, { ifNotExists: true, unlessExists: guard }),
    ).rejects.toBeInstanceOf(ConditionFailed)
  })

  it('does not read a false condition mixed with a conflict as "already there"', async () => {
    const store = storeThrowing(cancelled('ConditionalCheckFailed', 'TransactionConflict'))
    await expect(
      store.put(item, { ifNotExists: true, unlessExists: guard }),
    ).rejects.not.toBeInstanceOf(ConditionFailed)
  })

  it('lets any other cancellation reason through, so a conflict or throttle is never read as "already there"', async () => {
    for (const code of ['TransactionConflict', 'ThrottlingError', 'ValidationError']) {
      const store = storeThrowing(cancelled('None', code))
      const result = store.put(item, { ifNotExists: true, unlessExists: guard })
      await expect(result).rejects.not.toBeInstanceOf(ConditionFailed)
      await expect(result).rejects.toThrow('cancelled')
    }
  })

  it('a plain conditional put failure is still ConditionFailed', async () => {
    const store = storeThrowing(
      Object.assign(new Error('x'), { name: 'ConditionalCheckFailedException' }),
    )
    await expect(store.put(item, { ifNotExists: true })).rejects.toBeInstanceOf(ConditionFailed)
  })
})
