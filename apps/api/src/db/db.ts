import type { PgAsyncDatabase } from 'drizzle-orm/pg-core';

/**
 * Driver-agnostic database type: production uses node-postgres (Neon), tests use PGlite.
 * Both expose the same query builder and `execute()`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgAsyncDatabase<any>;

/** Rows returned by db.execute() — both node-postgres and PGlite results expose `.rows`. */
export function rows<T>(result: unknown): T[] {
  return ((result as { rows?: T[] }).rows ?? (result as T[])) as T[];
}
