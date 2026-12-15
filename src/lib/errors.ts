export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong.'
}

/**
 * What the commissioner is told when a results sync throws. A refused schedule
 * replace (`ORPHANED_PICKS`) is the app saying no, not the provider being down,
 * so it is shown as itself; anything else is treated as a provider outage.
 */
export function syncFailureText(err: unknown): string {
  if ((err as { code?: unknown } | null)?.code === 'ORPHANED_PICKS') return errorMessage(err)
  return `Provider unavailable: ${errorMessage(err)} Enter results manually below — the league keeps running.`
}
