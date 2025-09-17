import { Pool } from 'pg'
import { BaseRepository } from './base-repository'

export interface Collection {
  id: number
  name: string
  description?: string
  organization_id: number
  created_by?: number
  weaviate_created: boolean
  user_id?: number // For backward compatibility
  access_level?: 'read' | 'write' | 'admin'
  permissions?: string[]
  created_at: Date
  updated_at: Date
}

export interface CreateCollectionData {
  name: string
  description?: string
  organization_id: number
  created_by?: number
  user_id?: number
  weaviate_created?: boolean
  access_level?: 'read' | 'write' | 'admin'
}

export interface UpdateCollectionData {
  name?: string
  description?: string
  weaviate_created?: boolean
}

export interface CollectionWithAccess extends Collection {
  user_access: {
    user_id: number
    role_id: number
    role_name: string
    permissions: any
    access_level: string
  }[]
}

export class CollectionsRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool)
  }

  /**
   * Create a new collection
   */
  async createCollection(data: CreateCollectionData): Promise<Collection> {
    const query = `
      INSERT INTO collections (name, description, organization_id, created_by, user_id, weaviate_created, access_level, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `
    
    const values = [
      data.name,
      data.description || '',
      data.organization_id,
      data.created_by || null,
      data.user_id || null,
      data.weaviate_created || false,
      data.access_level || 'admin',
      new Date(),
      new Date()
    ]
    
    const result = await this.query<Collection>(query, values)
    return result.rows[0]
  }

  /**
   * Get collection by ID
   */
  async getCollectionById(id: number): Promise<Collection | null> {
    return this.getById<Collection>('collections', id)
  }

  /**
   * Get collection by name
   */
  async getCollectionByName(name: string): Promise<Collection | null> {
    const collections = await this.getByColumn<Collection>('collections', 'name', name)
    return collections[0] || null
  }

  /**
   * Get collections by organization
   */
  async getCollectionsByOrganization(organizationId: number): Promise<Collection[]> {
    return this.getByColumn<Collection>('collections', 'organization_id', organizationId)
  }

  /**
   * Get collections by user (with access control)
   */
  async getCollectionsByUser(userId: number): Promise<Collection[]> {
    const query = `
      SELECT DISTINCT c.*
      FROM collections c
      LEFT JOIN users u ON u.id = $1
      LEFT JOIN organizations o ON o.clerk_organization_id = u.organization_id
      LEFT JOIN collections_permissions cp ON cp.collection_id = c.id AND cp.role_id = u.assigned_role_id
      WHERE (
        -- User is the creator of the collection
        c.user_id = $1 
        -- OR user is admin/owner (can see everything in their organization)
        OR (u.role IN ('admin', 'org:admin', 'org:owner') AND c.organization_id = o.id)
        -- OR user has collection_read permission for this collection
        OR (u.assigned_role_id IS NOT NULL AND cp.permissions @> '["collection_read"]'::jsonb)
      )
      ORDER BY c.created_at DESC
    `
    const result = await this.query<Collection>(query, [userId])
    return result.rows
  }

  /**
   * Get collection with access details
   */
  async getCollectionWithAccess(collectionId: number): Promise<CollectionWithAccess | null> {
    const collection = await this.getCollectionById(collectionId)
    if (!collection) {
      return null
    }

    // Since permissions are now stored directly in the collection,
    // we'll return the collection with its built-in permissions
    return {
      ...collection,
      user_access: [{
        user_id: collection.user_id || 0,
        role_id: 0, // No longer using roles for collection access
        role_name: 'owner',
        permissions: collection.permissions || [],
        access_level: collection.access_level || 'admin'
      }]
    }
  }

  /**
   * Update collection
   */
  async updateCollection(id: number, data: UpdateCollectionData): Promise<Collection | null> {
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
    if (data.weaviate_created !== undefined) {
      updateFields.push(`weaviate_created = $${paramIndex++}`)
      values.push(data.weaviate_created)
    }

    if (updateFields.length === 0) {
      return null
    }

    updateFields.push(`updated_at = $${paramIndex++}`)
    values.push(new Date())

    values.push(id)
    const query = `
      UPDATE collections 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `
    
    const result = await this.query<Collection>(query, values)
    return result.rows[0] || null
  }

  /**
   * Delete collection
   */
  async deleteCollection(id: number): Promise<boolean> {
    return this.deleteById('collections', id)
  }

  /**
   * Check if collection exists
   */
  async collectionExists(name: string, organizationId?: number): Promise<boolean> {
    const conditions: Record<string, any> = { name }
    if (organizationId) {
      conditions.organization_id = organizationId
    }
    return this.exists('collections', conditions)
  }

  /**
   * Get collections with pagination
   */
  async getCollectionsPaginated(
    page: number = 1,
    limit: number = 10,
    organizationId?: number,
    searchTerm?: string
  ) {
    const conditions: Record<string, any> = {}
    if (organizationId) {
      conditions.organization_id = organizationId
    }

    let whereClause = ''
    const values: any[] = []
    
    if (Object.keys(conditions).length > 0) {
      whereClause = 'WHERE ' + Object.keys(conditions)
        .map((key, index) => `${key} = $${index + 1}`)
        .join(' AND ')
      values.push(...Object.values(conditions))
    }

    if (searchTerm) {
      const searchCondition = `name ILIKE $${values.length + 1} OR description ILIKE $${values.length + 1}`
      whereClause += whereClause ? ` AND (${searchCondition})` : `WHERE ${searchCondition}`
      values.push(`%${searchTerm}%`)
    }

    const offset = (page - 1) * limit
    
    // Get total count
    const countQuery = `SELECT COUNT(*) as count FROM collections ${whereClause}`
    const countResult = await this.query(countQuery, values)
    const total = parseInt(countResult.rows[0].count)
    
    // Get paginated data
    const dataQuery = `
      SELECT * FROM collections 
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `
    const dataResult = await this.query<Collection>(dataQuery, [...values, limit, offset])
    
    return {
      data: dataResult.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  }

  /**
   * Mark collection as created in Weaviate
   */
  async markWeaviateCreated(collectionId: number): Promise<Collection | null> {
    return this.updateById<Collection>('collections', collectionId, { 
      weaviate_created: true 
    })
  }

  /**
   * Get collections that need to be created in Weaviate
   */
  async getCollectionsPendingWeaviateCreation(): Promise<Collection[]> {
    return this.getByConditions<Collection>('collections', { 
      weaviate_created: false 
    })
  }

  /**
   * Search collections
   */
  async searchCollections(
    searchTerm: string, 
    organizationId?: number
  ): Promise<Collection[]> {
    let query = `
      SELECT * FROM collections 
      WHERE (name ILIKE $1 OR description ILIKE $1)
    `
    const values = [`%${searchTerm}%`]
    
    if (organizationId) {
      query += ' AND organization_id = $2'
      values.push(organizationId.toString())
    }
    
    query += ' ORDER BY name ASC'
    
    const result = await this.query<Collection>(query, values)
    return result.rows
  }
}
