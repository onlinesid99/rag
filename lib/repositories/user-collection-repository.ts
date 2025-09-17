import { Pool } from 'pg'
import { BaseRepository } from './base-repository'

export interface UserCollection {
  id: number
  user_id: number
  collection_name: string
  access_level: 'read' | 'write' | 'admin'
  created_at: Date
}

export interface CreateUserCollectionData {
  user_id: number
  collection_name: string
  access_level?: 'read' | 'write' | 'admin'
}

/**
 * @deprecated Use CollectionsRepository and CollectionAccessRepository instead
 * This class is kept for backward compatibility
 */
export class UserCollectionRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool)
  }

  async createOrUpdateUserCollection(collectionData: CreateUserCollectionData): Promise<UserCollection> {
    const query = `
      INSERT INTO collections (user_id, name, access_level, created_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (user_id, name)
      DO UPDATE SET 
        access_level = EXCLUDED.access_level,
        created_at = CASE 
          WHEN collections.created_at IS NULL THEN NOW()
          ELSE collections.created_at
        END
      RETURNING *
    `
    
    const values = [
      collectionData.user_id,
      collectionData.collection_name,
      collectionData.access_level || 'admin'
    ]

    const result = await this.query<UserCollection & { name: string }>(query, values)
    return result.rows[0]
  }

  async getUserCollections(userId: number): Promise<UserCollection[]> {
    const query = 'SELECT id as id, user_id as user_id, name as collection_name, access_level as access_level, created_at as created_at FROM collections WHERE user_id = $1 ORDER BY created_at DESC'
    const result = await this.query<UserCollection>(query, [userId])
    return result.rows as UserCollection[]
  }

  async getUserCollection(userId: number, collectionName: string): Promise<UserCollection | null> {
    const query = 'SELECT id as id, user_id as user_id, name as collection_name, access_level as access_level, created_at as created_at FROM collections WHERE user_id = $1 AND name = $2'
    const result = await this.query<UserCollection>(query, [userId, collectionName])
    return (result.rows[0] as UserCollection) || null
  }

  async deleteUserCollection(userId: number, collectionName: string): Promise<boolean> {
    const query = 'DELETE FROM collections WHERE user_id = $1 AND name = $2'
    const result = await this.query(query, [userId, collectionName])
    return (result.rowCount ?? 0) > 0
  }

  async updateUserCollectionAccess(userId: number, collectionName: string, accessLevel: 'read' | 'write' | 'admin'): Promise<UserCollection | null> {
    const query = `
      UPDATE collections 
      SET access_level = $3, updated_at = NOW()
      WHERE user_id = $1 AND name = $2
      RETURNING *
    `
    const result = await this.query<UserCollection>(query, [userId, collectionName, accessLevel])
    return (result.rows[0] as UserCollection) || null
  }
}
