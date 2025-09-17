import { Pool } from 'pg'
import { readFileSync } from 'fs'
import { join } from 'path'

export interface MigrationResult {
  success: boolean
  message: string
  error?: string
}

export class DatabaseMigration {
  private pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  /**
   * Run a migration file
   */
  async runMigration(migrationFile: string): Promise<MigrationResult> {
    const client = await this.pool.connect()
    
    try {
      await client.query('BEGIN')
      
      // Read migration file
      const migrationPath = join(process.cwd(), 'sql', 'migrations', migrationFile)
      const migrationSQL = readFileSync(migrationPath, 'utf8')
      
      // Execute migration
      await client.query(migrationSQL)
      
      await client.query('COMMIT')
      
      return {
        success: true,
        message: `Migration ${migrationFile} completed successfully`
      }
    } catch (error) {
      await client.query('ROLLBACK')
      
      return {
        success: false,
        message: `Migration ${migrationFile} failed`,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    } finally {
      client.release()
    }
  }

  /**
   * Check if migration has been run
   */
  async isMigrationRun(migrationName: string): Promise<boolean> {
    try {
      // Create migrations table if it doesn't exist
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS migrations (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) UNIQUE NOT NULL,
          executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        )
      `)
      
      const result = await this.pool.query(
        'SELECT 1 FROM migrations WHERE name = $1',
        [migrationName]
      )
      
      return result.rows.length > 0
    } catch (error) {
      console.error('Error checking migration status:', error)
      return false
    }
  }

  /**
   * Mark migration as run
   */
  async markMigrationRun(migrationName: string): Promise<void> {
    await this.pool.query(
      'INSERT INTO migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [migrationName]
    )
  }

  /**
   * Run migration if not already run
   */
  async runMigrationIfNeeded(migrationFile: string): Promise<MigrationResult> {
    const migrationName = migrationFile.replace('.sql', '')
    
    if (await this.isMigrationRun(migrationName)) {
      return {
        success: true,
        message: `Migration ${migrationName} already run, skipping`
      }
    }
    
    const result = await this.runMigration(migrationFile)
    
    if (result.success) {
      await this.markMigrationRun(migrationName)
    }
    
    return result
  }

  /**
   * Run all pending migrations
   */
  async runAllMigrations(): Promise<MigrationResult[]> {
    const migrations = [
      '001_create_users_and_organizations.sql',
      '002_enhance_collections_with_roles_permissions.sql'
    ]
    
    const results: MigrationResult[] = []
    
    for (const migration of migrations) {
      const result = await this.runMigrationIfNeeded(migration)
      results.push(result)
      
      if (!result.success) {
        console.error(`Migration ${migration} failed:`, result.error)
        break
      }
    }
    
    return results
  }

  /**
   * Get migration status
   */
  async getMigrationStatus(): Promise<{
    run: string[]
    pending: string[]
  }> {
    const allMigrations = [
      '001_create_users_and_organizations',
      '002_enhance_collections_with_roles_permissions'
    ]
    
    const runMigrations: string[] = []
    const pendingMigrations: string[] = []
    
    for (const migration of allMigrations) {
      if (await this.isMigrationRun(migration)) {
        runMigrations.push(migration)
      } else {
        pendingMigrations.push(migration)
      }
    }
    
    return { run: runMigrations, pending: pendingMigrations }
  }
}
