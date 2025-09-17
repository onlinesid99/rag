import { Pool } from 'pg'

export interface User {
  id: number
  clerk_user_id: string
  role: string
  organization_id: string
  assigned_collections: string[]
  assigned_role_id?: number
  created_at: Date
  updated_at: Date
}

export interface CreateUserData {
  clerk_user_id: string
  role: string
  organization_id: string
  assigned_collections?: string[]
  assigned_role_id?: number
}

export interface UpdateUserData {
  role?: string
  organization_id?: string
  assigned_collections?: string[]
  assigned_role_id?: number
}

export class UserRepository {
  private pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async createUser(userData: CreateUserData): Promise<User> {
    const query = `
      INSERT INTO users (clerk_user_id, role, organization_id, assigned_collections, assigned_role_id, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      RETURNING *
    `
    
    const values = [
      userData.clerk_user_id,
      userData.role,
      userData.organization_id,
      userData.assigned_collections || [],
      userData.assigned_role_id || null
    ]

    const result = await this.pool.query(query, values)
    return result.rows[0]
  }

  async getUserByClerkId(clerkUserId: string): Promise<User | null> {
    const query = 'SELECT * FROM users WHERE clerk_user_id = $1'
    const result = await this.pool.query(query, [clerkUserId])
    return result.rows[0] || null
  }

  async updateUser(clerkUserId: string, userData: UpdateUserData): Promise<User | null> {
    const fields = []
    const values = []
    let paramCount = 1

    if (userData.role !== undefined) {
      fields.push(`role = $${paramCount}`)
      values.push(userData.role)
      paramCount++
    }

    if (userData.organization_id !== undefined) {
      fields.push(`organization_id = $${paramCount}`)
      values.push(userData.organization_id)
      paramCount++
    }

    if (userData.assigned_collections !== undefined) {
      fields.push(`assigned_collections = $${paramCount}`)
      values.push(userData.assigned_collections)
      paramCount++
    }

    if (fields.length === 0) {
      return this.getUserByClerkId(clerkUserId)
    }

    fields.push(`updated_at = NOW()`)
    values.push(clerkUserId)

    const query = `
      UPDATE users 
      SET ${fields.join(', ')}
      WHERE clerk_user_id = $${paramCount}
      RETURNING *
    `

    const result = await this.pool.query(query, values)
    return result.rows[0] || null
  }

  async deleteUser(clerkUserId: string): Promise<boolean> {
    const query = 'DELETE FROM users WHERE clerk_user_id = $1'
    const result = await this.pool.query(query, [clerkUserId])
    return (result.rowCount ?? 0) > 0
  }

  async getUsersByOrganization(organizationId: string): Promise<User[]> {
    const query = 'SELECT * FROM users WHERE organization_id = $1 ORDER BY created_at DESC'
    const result = await this.pool.query(query, [organizationId])
    return result.rows
  }

  /**
   * Assign a role to a user
   */
  async assignRoleToUser(userId: number, roleId: number): Promise<User | null> {
    const query = `
      UPDATE users 
      SET assigned_role_id = $2, updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `
    const result = await this.pool.query(query, [userId, roleId])
    return result.rows[0] || null
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: number): Promise<User | null> {
    const query = 'SELECT * FROM users WHERE id = $1'
    const result = await this.pool.query(query, [userId])
    return result.rows[0] || null
  }
}
