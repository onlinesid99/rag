import { Pool } from 'pg'
import { BaseRepository } from './base-repository'

export interface CollectionPermission {
  id: number
  collection_id: number
  role_id: number
  permissions: string[]
  permission_categories: Record<string, string[]>
  created_at: Date
  updated_at: Date
}

export interface CreateCollectionPermissionData {
  collection_id: number
  role_id: number
  permissions?: string[]
  permission_categories?: Record<string, string[]>
}

export interface UpdateCollectionPermissionData {
  permissions?: string[]
  permission_categories?: Record<string, string[]>
}

export interface RolePermissions {
  role_id: number
  role_name: string
  permissions: string[]
  permission_categories: Record<string, string[]>
}

export class CollectionsPermissionsRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool)
  }

  /**
   * Create or update collection permissions for a role
   */
  async upsertCollectionPermissions(data: CreateCollectionPermissionData): Promise<CollectionPermission> {
    const query = `
      INSERT INTO collections_permissions (collection_id, role_id, permissions, permission_categories, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (collection_id, role_id)
      DO UPDATE SET
        permissions = EXCLUDED.permissions,
        permission_categories = EXCLUDED.permission_categories,
        updated_at = EXCLUDED.updated_at
      RETURNING *
    `
    
    const values = [
      data.collection_id,
      data.role_id,
      JSON.stringify(data.permissions || []),
      JSON.stringify(data.permission_categories || {}),
      new Date(),
      new Date()
    ]
    
    const result = await this.query<CollectionPermission>(query, values)
    return result.rows[0]
  }

  /**
   * Get permissions for a specific collection and role
   */
  async getCollectionRolePermissions(collectionId: number, roleId: number): Promise<CollectionPermission | null> {
    const query = `
      SELECT * FROM collections_permissions 
      WHERE collection_id = $1 AND role_id = $2
    `
    const result = await this.query<CollectionPermission>(query, [collectionId, roleId])
    return result.rows[0] || null
  }

  /**
   * Get all role permissions for a specific collection
   */
  async getCollectionPermissions(collectionId: number): Promise<RolePermissions[]> {
    const query = `
      SELECT 
        cp.id,
        cp.collection_id,
        cp.role_id,
        r.name as role_name,
        cp.permissions,
        cp.permission_categories,
        cp.created_at,
        cp.updated_at
      FROM collections_permissions cp
      JOIN roles r ON r.id = cp.role_id
      WHERE cp.collection_id = $1
      ORDER BY r.name ASC
    `
    const result = await this.query<RolePermissions & { id: number, collection_id: number, created_at: Date, updated_at: Date }>(query, [collectionId])
    
    return result.rows.map(row => ({
      role_id: row.role_id,
      role_name: row.role_name,
      permissions: row.permissions,
      permission_categories: row.permission_categories
    }))
  }

  /**
   * Update permissions for a specific collection and role
   */
  async updateCollectionRolePermissions(
    collectionId: number, 
    roleId: number, 
    data: UpdateCollectionPermissionData
  ): Promise<CollectionPermission | null> {
    const updateFields = []
    const values = []
    let paramIndex = 1

    if (data.permissions !== undefined) {
      updateFields.push(`permissions = $${paramIndex++}`)
      values.push(JSON.stringify(data.permissions))
    }
    
    if (data.permission_categories !== undefined) {
      updateFields.push(`permission_categories = $${paramIndex++}`)
      values.push(JSON.stringify(data.permission_categories))
    }

    if (updateFields.length === 0) {
      return null
    }

    updateFields.push(`updated_at = $${paramIndex++}`)
    values.push(new Date())
    values.push(collectionId, roleId)

    const query = `
      UPDATE collections_permissions 
      SET ${updateFields.join(', ')}
      WHERE collection_id = $${paramIndex} AND role_id = $${paramIndex + 1}
      RETURNING *
    `
    
    const result = await this.query<CollectionPermission>(query, values)
    return result.rows[0] || null
  }

  /**
   * Delete permissions for a specific collection and role
   */
  async deleteCollectionRolePermissions(collectionId: number, roleId: number): Promise<boolean> {
    const query = `
      DELETE FROM collections_permissions 
      WHERE collection_id = $1 AND role_id = $2
    `
    const result = await this.query(query, [collectionId, roleId])
    return (result.rowCount ?? 0) > 0
  }

  /**
   * Delete all permissions for a collection
   */
  async deleteCollectionPermissions(collectionId: number): Promise<boolean> {
    const query = `
      DELETE FROM collections_permissions 
      WHERE collection_id = $1
    `
    const result = await this.query(query, [collectionId])
    return (result.rowCount ?? 0) > 0
  }

  /**
   * Delete all permissions for a role
   */
  async deleteRolePermissions(roleId: number): Promise<boolean> {
    const query = `
      DELETE FROM collections_permissions 
      WHERE role_id = $1
    `
    const result = await this.query(query, [roleId])
    return (result.rowCount ?? 0) > 0
  }

  /**
   * Get all unique permissions across all collections
   */
  async getAllUniquePermissions(): Promise<{ permission: string, category: string }[]> {
    const query = `
      SELECT DISTINCT 
        jsonb_array_elements_text(permissions) as permission,
        jsonb_object_keys(permission_categories) as category
      FROM collections_permissions
      WHERE permissions IS NOT NULL 
        AND permissions != '[]'::jsonb
        AND permission_categories IS NOT NULL 
        AND permission_categories != '{}'::jsonb
      ORDER BY category, permission
    `
    const result = await this.query<{ permission: string, category: string }>(query)
    return result.rows
  }

  /**
   * Get permission categories with their permissions
   */
  async getPermissionCategories(): Promise<Record<string, string[]>> {
    const query = `
      SELECT DISTINCT 
        jsonb_object_keys(permission_categories) as category,
        jsonb_array_elements_text(permission_categories->jsonb_object_keys(permission_categories)) as permission
      FROM collections_permissions
      WHERE permission_categories IS NOT NULL 
        AND permission_categories != '{}'::jsonb
      ORDER BY category, permission
    `
    const result = await this.query<{ category: string, permission: string }>(query)
    
    return result.rows.reduce((groups, row) => {
      if (!groups[row.category]) {
        groups[row.category] = []
      }
      if (!groups[row.category].includes(row.permission)) {
        groups[row.category].push(row.permission)
      }
      return groups
    }, {} as Record<string, string[]>)
  }

  /**
   * Check if a role has a specific permission for a collection
   */
  async roleHasPermission(collectionId: number, roleId: number, permission: string): Promise<boolean> {
    const query = `
      SELECT 1 FROM collections_permissions 
      WHERE collection_id = $1 
        AND role_id = $2 
        AND permissions @> $3
    `
    const result = await this.query(query, [collectionId, roleId, JSON.stringify([permission])])
    return result.rows.length > 0
  }

  /**
   * Get collections that a role has access to
   */
  async getCollectionsForRole(roleId: number): Promise<{ collection_id: number, permissions: string[] }[]> {
    const query = `
      SELECT collection_id, permissions
      FROM collections_permissions 
      WHERE role_id = $1
      ORDER BY collection_id
    `
    const result = await this.query<{ collection_id: number, permissions: string[] }>(query, [roleId])
    return result.rows
  }

  /**
   * Check if a user has a specific permission for a collection
   */
  async checkUserPermission(collectionId: number, roleId: number, permission: string): Promise<boolean> {
    return this.roleHasPermission(collectionId, roleId, permission)
  }
}
