import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import {
  BatchGetCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb'
import {
  ConditionFailed,
  type Item,
  type PutOptions,
  type QueryOptions,
  type TableStore,
} from './store'

/**
 * True only when a write failed because one of ITS conditions was false. A cancelled
 * transaction is also cancelled for conflicts, throttling and validation errors; those
 * are not "already there" and must surface, so the caller fails loudly and a re-run repairs it.
 */
function isConditionOnly(reasons: Array<{ Code?: string } | undefined>): boolean {
  // At least one false condition, and no other reason (conflict, throttle, validation...).
  const codes = reasons.map((r) => r?.Code ?? 'None')
  return (
    codes.includes('ConditionalCheckFailed') &&
    codes.every((c) => c === 'ConditionalCheckFailed' || c === 'None')
  )
}

export function isConditionFailure(err: unknown): boolean {
  const e = err as { name?: string; CancellationReasons?: Array<{ Code?: string } | undefined> }
  if (e?.name === 'ConditionalCheckFailedException') return true
  if (e?.name === 'TransactionCanceledException')
    return isConditionOnly(e.CancellationReasons ?? [])
  return false
}

/** DynamoDB implementation of TableStore (one on-demand table). */
export class DynamoStore implements TableStore {
  private readonly doc: DynamoDBDocumentClient
  private readonly tableName: string

  constructor(tableName: string, client: DynamoDBClient = new DynamoDBClient({})) {
    this.tableName = tableName
    this.doc = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    })
  }

  async get(PK: string, SK: string): Promise<Item | null> {
    const r = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { PK, SK } }))
    return (r.Item as Item | undefined) ?? null
  }

  async put(item: Item, options: PutOptions = {}): Promise<void> {
    let ConditionExpression: string | undefined
    let ExpressionAttributeNames: Record<string, string> | undefined
    let ExpressionAttributeValues: Record<string, unknown> | undefined
    if (options.ifNotExists) {
      ConditionExpression = 'attribute_not_exists(PK)'
    } else if (options.ifEquals) {
      ConditionExpression = '#a = :v'
      ExpressionAttributeNames = { '#a': options.ifEquals.attr }
      ExpressionAttributeValues = { ':v': options.ifEquals.value }
    }
    try {
      if (options.unlessExists) {
        // One atomic write: the guard row must be absent AND this write's own condition must hold.
        await this.doc.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                ConditionCheck: {
                  TableName: this.tableName,
                  Key: { PK: options.unlessExists.PK, SK: options.unlessExists.SK },
                  ConditionExpression: 'attribute_not_exists(PK)',
                },
              },
              {
                Put: {
                  TableName: this.tableName,
                  Item: item,
                  ConditionExpression,
                  ExpressionAttributeNames,
                  ExpressionAttributeValues,
                },
              },
            ],
          }),
        )
        return
      }
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: item,
          ConditionExpression,
          ExpressionAttributeNames,
          ExpressionAttributeValues,
        }),
      )
    } catch (err) {
      if (isConditionFailure(err)) throw new ConditionFailed()
      throw err
    }
  }

  async delete(PK: string, SK: string): Promise<void> {
    await this.doc.send(new DeleteCommand({ TableName: this.tableName, Key: { PK, SK } }))
  }

  async query(PK: string, prefix = '', options: QueryOptions = {}): Promise<Item[]> {
    const items: Item[] = []
    let ExclusiveStartKey: Record<string, unknown> | undefined
    do {
      const r = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: prefix ? 'PK = :pk AND begins_with(SK, :sk)' : 'PK = :pk',
          ExpressionAttributeValues: prefix ? { ':pk': PK, ':sk': prefix } : { ':pk': PK },
          ScanIndexForward: !options.descending,
          Limit: options.limit,
          ExclusiveStartKey,
        }),
      )
      items.push(...((r.Items as Item[] | undefined) ?? []))
      ExclusiveStartKey = r.LastEvaluatedKey
      if (options.limit && items.length >= options.limit) break
    } while (ExclusiveStartKey)
    return options.limit ? items.slice(0, options.limit) : items
  }

  async batchGet(keys: Array<{ PK: string; SK: string }>): Promise<Item[]> {
    // DynamoDB rejects a batch that names the same key twice.
    const unique = uniqueKeys(keys)
    return batchGetAll(async (chunk) => {
      const r = await this.doc.send(
        new BatchGetCommand({ RequestItems: { [this.tableName]: { Keys: chunk } } }),
      )
      return {
        items: (r.Responses?.[this.tableName] as Item[] | undefined) ?? [],
        unprocessed: (r.UnprocessedKeys?.[this.tableName]?.Keys ?? []) as Array<{
          PK: string
          SK: string
        }>,
      }
    }, unique)
  }
}

type Key = { PK: string; SK: string }

/** The same key listed twice is one key (DynamoDB refuses a batch that repeats one). */
export function uniqueKeys(keys: Key[]): Key[] {
  return [...new Map(keys.map((k) => [`${k.PK}\u0000${k.SK}`, k])).values()]
}

/**
 * BatchGetItem may hand back UnprocessedKeys (throttling, response size limit)
 * with a 200: they have to be asked for again or rows silently go missing.
 * Retries with a short backoff; gives up loudly rather than return a partial set.
 */
export async function batchGetAll(
  fetchChunk: (keys: Key[]) => Promise<{ items: Item[]; unprocessed: Key[] }>,
  keys: Key[],
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<Item[]> {
  const out: Item[] = []
  for (let i = 0; i < keys.length; i += 100) {
    let pending = keys.slice(i, i + 100)
    for (let attempt = 0; pending.length > 0; attempt++) {
      if (attempt >= 6) throw new Error(`DynamoDB left ${pending.length} keys unprocessed`)
      if (attempt > 0) await sleep(50 * 2 ** attempt)
      const r = await fetchChunk(pending)
      out.push(...r.items)
      pending = r.unprocessed
    }
  }
  return out
}
