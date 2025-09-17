import { Pool } from 'pg'

export interface PendingInvitation {
  id: number
  clerk_invitation_id: string
  email_address: string
  organization_id: number
  assigned_role_id?: number
  invited_by_clerk_user_id: string
  status: 'pending' | 'accepted' | 'expired' | 'revoked'
  created_at: Date
  updated_at: Date
  expires_at?: Date
  accepted_at?: Date
}

export interface CreatePendingInvitationData {
  clerk_invitation_id: string
  email_address: string
  organization_id: number
  assigned_role_id?: number
  invited_by_clerk_user_id: string
  expires_at?: Date
}

export class PendingInvitationsRepository {
  constructor(private pool: Pool) {}

  /**
   * Create a new pending invitation record
   */
  async createPendingInvitation(data: CreatePendingInvitationData): Promise<PendingInvitation | null> {
    try {
      const query = `
        INSERT INTO pending_invitations (
          clerk_invitation_id, 
          email_address, 
          organization_id, 
          assigned_role_id, 
          invited_by_clerk_user_id,
          expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `
      
      const result = await this.pool.query(query, [
        data.clerk_invitation_id,
        data.email_address,
        data.organization_id,
        data.assigned_role_id || null,
        data.invited_by_clerk_user_id,
        data.expires_at || null
      ])

      return result.rows[0] || null
    } catch (error) {
      console.error('Error creating pending invitation:', error)
      return null
    }
  }

  /**
   * Get pending invitation by Clerk invitation ID
   */
  async getPendingInvitationByClerkId(clerkInvitationId: string): Promise<PendingInvitation | null> {
    try {
      const query = `
        SELECT * FROM pending_invitations 
        WHERE clerk_invitation_id = $1
      `
      
      const result = await this.pool.query(query, [clerkInvitationId])
      return result.rows[0] || null
    } catch (error) {
      console.error('Error getting pending invitation by Clerk ID:', error)
      return null
    }
  }

  /**
   * Get pending invitation by email address for an organization
   */
  async getPendingInvitationByEmail(emailAddress: string, organizationId: number): Promise<PendingInvitation | null> {
    try {
      const query = `
        SELECT * FROM pending_invitations 
        WHERE email_address = $1 AND organization_id = $2 AND status = 'pending'
        ORDER BY created_at DESC
        LIMIT 1
      `
      
      const result = await this.pool.query(query, [emailAddress, organizationId])
      return result.rows[0] || null
    } catch (error) {
      console.error('Error getting pending invitation by email:', error)
      return null
    }
  }

  /**
   * Mark invitation as accepted and return assigned role ID
   */
  async acceptInvitation(clerkInvitationId: string): Promise<{ assignedRoleId?: number } | null> {
    try {
      const query = `
        UPDATE pending_invitations 
        SET status = 'accepted', accepted_at = NOW(), updated_at = NOW()
        WHERE clerk_invitation_id = $1 AND status = 'pending'
        RETURNING assigned_role_id
      `
      
      const result = await this.pool.query(query, [clerkInvitationId])
      
      if (result.rows.length === 0) {
        return null
      }

      return {
        assignedRoleId: result.rows[0].assigned_role_id
      }
    } catch (error) {
      console.error('Error accepting invitation:', error)
      return null
    }
  }

  /**
   * Get all pending invitations for an organization
   */
  async getPendingInvitationsByOrganization(organizationId: number): Promise<PendingInvitation[]> {
    try {
      const query = `
        SELECT pi.*, r.name as role_name
        FROM pending_invitations pi
        LEFT JOIN roles r ON pi.assigned_role_id = r.id
        WHERE pi.organization_id = $1 AND pi.status = 'pending'
        ORDER BY pi.created_at DESC
      `
      
      const result = await this.pool.query(query, [organizationId])
      return result.rows
    } catch (error) {
      console.error('Error getting pending invitations by organization:', error)
      return []
    }
  }

  /**
   * Update invitation status
   */
  async updateInvitationStatus(
    clerkInvitationId: string, 
    status: 'accepted' | 'expired' | 'revoked'
  ): Promise<boolean> {
    try {
      const query = `
        UPDATE pending_invitations 
        SET status = $1, updated_at = NOW()
        WHERE clerk_invitation_id = $2
      `
      
      const result = await this.pool.query(query, [status, clerkInvitationId])
      return (result.rowCount || 0) > 0
    } catch (error) {
      console.error('Error updating invitation status:', error)
      return false
    }
  }
}
