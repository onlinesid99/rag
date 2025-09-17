import { Pool } from 'pg'

export interface Organization {
  id: number
  clerk_organization_id: string
  name: string
  default_collection_name: string
  created_at: Date
  updated_at: Date
}

export interface CreateOrganizationData {
  clerk_organization_id: string
  name: string
  default_collection_name: string
}

export interface UpdateOrganizationData {
  name?: string
  default_collection_name?: string
}

export class OrganizationRepository {
  private pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  async createOrganization(orgData: CreateOrganizationData): Promise<Organization> {
    const query = `
      INSERT INTO organizations (clerk_organization_id, name, default_collection_name, created_at, updated_at)
      VALUES ($1, $2, $3, NOW(), NOW())
      RETURNING *
    `
    
    const values = [
      orgData.clerk_organization_id,
      orgData.name,
      orgData.default_collection_name
    ]

    const result = await this.pool.query(query, values)
    return result.rows[0]
  }

  async getOrganizationByClerkId(clerkOrganizationId: string): Promise<Organization | null> {
    const query = 'SELECT * FROM organizations WHERE clerk_organization_id = $1'
    const result = await this.pool.query(query, [clerkOrganizationId])
    return result.rows[0] || null
  }

  async updateOrganization(clerkOrganizationId: string, orgData: UpdateOrganizationData): Promise<Organization | null> {
    const fields = []
    const values = []
    let paramCount = 1

    if (orgData.name !== undefined) {
      fields.push(`name = $${paramCount}`)
      values.push(orgData.name)
      paramCount++
    }

    if (orgData.default_collection_name !== undefined) {
      fields.push(`default_collection_name = $${paramCount}`)
      values.push(orgData.default_collection_name)
      paramCount++
    }

    if (fields.length === 0) {
      return this.getOrganizationByClerkId(clerkOrganizationId)
    }

    fields.push(`updated_at = NOW()`)
    values.push(clerkOrganizationId)

    const query = `
      UPDATE organizations 
      SET ${fields.join(', ')}
      WHERE clerk_organization_id = $${paramCount}
      RETURNING *
    `

    const result = await this.pool.query(query, values)
    return result.rows[0] || null
  }

  async deleteOrganization(clerkOrganizationId: string): Promise<boolean> {
    const query = 'DELETE FROM organizations WHERE clerk_organization_id = $1'
    const result = await this.pool.query(query, [clerkOrganizationId])
    return (result.rowCount ?? 0) > 0
  }

  async getAllOrganizations(): Promise<Organization[]> {
    const query = 'SELECT * FROM organizations ORDER BY created_at DESC'
    const result = await this.pool.query(query)
    return result.rows
  }
}
