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

export const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: true }, // Neon serves publicly-trusted certs
      max: 5,            // keep connections low for serverless
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000
    })
  : null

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
