import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg'

/**
 * Base repository class with common database operations
 * Implements DRY pattern for database interactions
 */
export abstract class BaseRepository {
  protected pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  /**
   * Execute a query with parameters
   */
  protected async query<T extends QueryResultRow = QueryResultRow>(
    text: string, 
    params: any[] = []
  ): Promise<QueryResult<T>> {
    const client = await this.pool.connect()
    try {
      return await client.query(text, params)
    } finally {
      client.release()
    }
  }

  /**
   * Execute a transaction with multiple queries
   */
  protected async transaction<T>(
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await callback(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  /**
   * Get a single record by ID
   */
  protected async getById<T extends QueryResultRow = QueryResultRow>(
    table: string, 
    id: number, 
    columns: string = '*'
  ): Promise<T | null> {
    const result = await this.query<T>(`SELECT ${columns} FROM ${table} WHERE id = $1`, [id])
    return result.rows[0] || null
  }

  /**
   * Get records by a specific column
   */
  protected async getByColumn<T extends QueryResultRow = QueryResultRow>(
    table: string, 
    column: string, 
    value: any, 
    columns: string = '*'
  ): Promise<T[]> {
    const result = await this.query<T>(`SELECT ${columns} FROM ${table} WHERE ${column} = $1`, [value])
    return result.rows
  }

  /**
   * Get records by multiple conditions
   */
  protected async getByConditions<T extends QueryResultRow = QueryResultRow>(
    table: string, 
    conditions: Record<string, any>, 
    columns: string = '*'
  ): Promise<T[]> {
    const whereClause = Object.keys(conditions)
      .map((key, index) => `${key} = $${index + 1}`)
      .join(' AND ')
    
    const values = Object.values(conditions)
    const result = await this.query<T>(`SELECT ${columns} FROM ${table} WHERE ${whereClause}`, values)
    return result.rows
  }

  /**
   * Insert a record and return the created record
   */
  protected async insert<T extends QueryResultRow = QueryResultRow>(
    table: string, 
    data: Record<string, any>, 
    returning: string = '*'
  ): Promise<T> {
    const columns = Object.keys(data)
    const values = Object.values(data)
    const placeholders = values.map((_, index) => `$${index + 1}`).join(', ')
    
    const query = `
      INSERT INTO ${table} (${columns.join(', ')})
      VALUES (${placeholders})
      RETURNING ${returning}
    `
    
    const result = await this.query<T>(query, values)
    return result.rows[0]
  }

  /**
   * Update a record by ID
   */
  protected async updateById<T extends QueryResultRow = QueryResultRow>(
    table: string, 
    id: number, 
    data: Record<string, any>, 
    returning: string = '*'
  ): Promise<T | null> {
    const columns = Object.keys(data)
    const values = Object.values(data)
    const setClause = columns.map((col, index) => `${col} = $${index + 1}`).join(', ')
    
    const query = `
      UPDATE ${table}
      SET ${setClause}, updated_at = NOW()
      WHERE id = $${values.length + 1}
      RETURNING ${returning}
    `
    
    const result = await this.query<T>(query, [...values, id])
    return result.rows[0] || null
  }

  /**
   * Delete a record by ID
   */
  protected async deleteById(table: string, id: number): Promise<boolean> {
    const result = await this.query(`DELETE FROM ${table} WHERE id = $1`, [id])
    return (result.rowCount ?? 0) > 0
  }

  /**
   * Check if a record exists
   */
  protected async exists(table: string, conditions: Record<string, any>): Promise<boolean> {
    const whereClause = Object.keys(conditions)
      .map((key, index) => `${key} = $${index + 1}`)
      .join(' AND ')
    
    const values = Object.values(conditions)
    const result = await this.query(`SELECT 1 FROM ${table} WHERE ${whereClause} LIMIT 1`, values)
    return result.rows.length > 0
  }

  /**
   * Count records by conditions
   */
  protected async count(table: string, conditions: Record<string, any> = {}): Promise<number> {
    if (Object.keys(conditions).length === 0) {
      const result = await this.query(`SELECT COUNT(*) as count FROM ${table}`)
      return parseInt(result.rows[0].count)
    }

    const whereClause = Object.keys(conditions)
      .map((key, index) => `${key} = $${index + 1}`)
      .join(' AND ')
    
    const values = Object.values(conditions)
    const result = await this.query(`SELECT COUNT(*) as count FROM ${table} WHERE ${whereClause}`, values)
    return parseInt(result.rows[0].count)
  }

  /**
   * Paginate results
   */
  protected async paginate<T extends QueryResultRow = QueryResultRow>(
    table: string, 
    page: number = 1, 
    limit: number = 10, 
    conditions: Record<string, any> = {},
    orderBy: string = 'id',
    orderDirection: 'ASC' | 'DESC' = 'ASC'
  ): Promise<{ data: T[], total: number, page: number, limit: number, totalPages: number }> {
    const offset = (page - 1) * limit
    const whereClause = Object.keys(conditions).length > 0 
      ? `WHERE ${Object.keys(conditions).map((key, index) => `${key} = $${index + 1}`).join(' AND ')}`
      : ''
    
    const values = Object.values(conditions)
    
    // Get total count
    const countQuery = `SELECT COUNT(*) as count FROM ${table} ${whereClause}`
    const countResult = await this.query(countQuery, values)
    const total = parseInt(countResult.rows[0].count)
    
    // Get paginated data
    const dataQuery = `
      SELECT * FROM ${table} 
      ${whereClause}
      ORDER BY ${orderBy} ${orderDirection}
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `
    const dataResult = await this.query<T>(dataQuery, [...values, limit, offset])
    
    return {
      data: dataResult.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  }
}
