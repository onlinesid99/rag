import { Pool } from 'pg'

// Database connection pool
let pool: Pool | null = null

export function getDatabasePool(): Pool {
  if (!pool) {
    pool = new Pool({
      host: process.env.DATABASE_HOST || 'localhost',
      port: parseInt(process.env.DATABASE_PORT || '5432'),
      user: process.env.DATABASE_USER || 'postgres',
      password: process.env.DATABASE_PASSWORD || 'password',
      database: process.env.DATABASE_NAME || 'asgard_rag',
      max: 10, // Maximum number of clients in the pool
      idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
      connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection could not be established
    })
  }
  return pool
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end()
    pool = null
  }
}
