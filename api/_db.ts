/**
 * Neon serverless Postgres connection pool.
 *
 * Connects via DATABASE_URL (Neon connection string, e.g.
 * postgresql://user:password@ep-xxx.region.aws.neon.tech/dbname?sslmode=require).
 * Neon requires SSL, so we enable it by default.
 *
 * Import `query` or `pool` from this module in api/ serverless functions.
 */
import { Pool, type PoolClient } from 'pg'

if (!process.env.DATABASE_URL) {
  /* Neon is optional — the API gracefully falls back to in-memory storage
     when DATABASE_URL is not configured (local dev without Neon). */
}

const connectionString = process.env.DATABASE_URL?.trim()

/*
 * Neon (and most hosted Postgres providers) require SSL. `rejectUnauthorized`
 * is kept false so serverless runtimes with partial CA bundles / pooled
 * endpoints (PgBouncer) do not fail with "self-signed certificate in chain".
 * Plain local Postgres URLs without sslmode can opt out with ?sslmode=disable.
 */
const useSsl = Boolean(connectionString) && !/[?&]sslmode=disable/i.test(connectionString ?? '')

export const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 5,            // keep connections low for serverless
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000
    })
  : null

/* Prevent an idle-client error from crashing the serverless function. */
pool?.on('error', (err) => {
  console.error('[api/_db] idle client error:', err.message)
})

export async function query(
  text: string,
  params?: unknown[]
): Promise<import('pg').QueryResult> {
  if (!pool) throw new Error('DATABASE_URL is not configured')
  return pool.query(text, params)
}

export async function getClient(): Promise<PoolClient> {
  if (!pool) throw new Error('DATABASE_URL is not configured')
  return pool.connect()
}
