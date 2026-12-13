import { SeasonSnapshotSchema } from '../src/domain'

/**
 * The text the generator writes for a snapshot. The schema is not strict, so
 * parsing drops unknown keys; but the bundler ships the raw file. A fixture
 * whose raw text differs from this carries something the parse hides (an extra
 * key, a field on a stub, a blob), so the guards require equality.
 */
export function canonicalFixtureText(raw: string): string {
  return JSON.stringify(SeasonSnapshotSchema.parse(JSON.parse(raw)), null, 2) + '\n'
}
