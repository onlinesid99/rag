import { Pool } from 'pg'
import { BaseRepository } from './base-repository'

export interface Role {
  id: number
  name: string
  description?: string
  organization_id: number
  is_system_role: boolean
  created_at: Date
}

export interface CreateRoleData {
  name: string
  description?: string
  organization_id: number
  is_system_role?: boolean
}

export interface UpdateRoleData {
  name?: string
  description?: string
}

export class RolesRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool)
  }

  /**
   * Create a new role
   */
  async createRole(data: CreateRoleData): Promise<Role> {
    const query = `
      INSERT INTO roles (name, description, organization_id, is_system_role, created_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `
    
    const values = [
      data.name,
      data.description || '',
      data.organization_id,
      data.is_system_role || false,
      new Date()
    ]
    
    const result = await this.query<Role>(query, values)
    return result.rows[0]
  }

  /**
   * Get role by ID
   */
  async getRoleById(id: number): Promise<Role | null> {
    return this.getById<Role>('roles', id)
  }

  /**
   * Get role by name and organization
   */
  async getRoleByName(name: string, organizationId: number): Promise<Role | null> {
    const roles = await this.getByConditions<Role>('roles', { 
      name, 
      organization_id: organizationId 
    })
    return roles[0] || null
  }

  /**
   * Get all roles for an organization
   */
  async getRolesByOrganization(organizationId: number): Promise<Role[]> {
    return this.getByColumn<Role>('roles', 'organization_id', organizationId)
  }

  /**
   * Get custom roles (non-system roles) for an organization
   */
  async getCustomRoles(organizationId: number): Promise<Role[]> {
    const query = `
      SELECT * FROM roles 
      WHERE organization_id = $1 AND is_system_role = false
      ORDER BY name ASC
    `
    const result = await this.query<Role>(query, [organizationId])
    return result.rows
  }

  /**
   * Update role
   */
  async updateRole(id: number, data: UpdateRoleData): Promise<Role | null> {
    const updateFields = []
    const values = []
    let paramIndex = 1

    if (data.name !== undefined) {
      updateFields.push(`name = $${paramIndex++}`)
      values.push(data.name)
    }
    
    if (data.description !== undefined) {
      updateFields.push(`description = $${paramIndex++}`)
      values.push(data.description)
    }

    if (updateFields.length === 0) {
      return null
    }

    values.push(id)
    const query = `
      UPDATE roles 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `
    
    const result = await this.query<Role>(query, values)
    return result.rows[0] || null
  }

  /**
   * Delete role (only custom roles)
   */
  async deleteRole(id: number): Promise<boolean> {
    return this.deleteById('roles', id)
  }

  /**
   * Check if role exists by name and organization
   */
  async roleExists(name: string, organizationId: number): Promise<boolean> {
    return this.exists('roles', { name, organization_id: organizationId })
  }

  /**
   * Check if role is currently assigned to any users
   * Since we removed collection_access table, roles are not directly assigned to users
   * Custom database roles can always be deleted
   */
  async isRoleInUse(roleId: number): Promise<boolean> {
    // Since we removed the collection_access table and custom roles are not directly
    // assigned to users (users use Clerk roles), custom database roles can always be deleted
    return false
  }

  /**
   * Get roles with pagination
   */
  async getRolesPaginated(
    page: number = 1,
    limit: number = 10,
    organizationId: number,
    searchTerm?: string
  ): Promise<{ roles: Role[], total: number }> {
    const offset = (page - 1) * limit
    let whereClause = 'WHERE organization_id = $1'
    const queryParams: any[] = [organizationId]
    
    if (searchTerm) {
      whereClause += ' AND (name ILIKE $2 OR description ILIKE $2)'
      queryParams.push(`%${searchTerm}%`)
    }
    
    const countQuery = `SELECT COUNT(*) as total FROM roles ${whereClause}`
    const countResult = await this.query<{ total: string }>(countQuery, queryParams)
    const total = parseInt(countResult.rows[0].total)
    
    const dataQuery = `
      SELECT * FROM roles 
      ${whereClause}
      ORDER BY name ASC
      LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}
    `
    queryParams.push(limit, offset)
    
    const dataResult = await this.query<Role>(dataQuery, queryParams)
    
    return {
      roles: dataResult.rows,
      total
    }
  }
}
