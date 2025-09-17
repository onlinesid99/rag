import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { clerkClient } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { PendingInvitationsRepository } from '@/lib/repositories/pending-invitations-repository'

export async function POST(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const { emails, redirectUrl, roleId } = await request.json()

    if (!emails || !Array.isArray(emails) || emails.length === 0) {
      return NextResponse.json({ error: 'At least one email address is required' }, { status: 400 })
    }

    // Validate email addresses
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const invalidEmails = emails.filter(email => !emailRegex.test(email))
    if (invalidEmails.length > 0) {
      return NextResponse.json({ 
        error: `Invalid email addresses: ${invalidEmails.join(', ')}` 
      }, { status: 400 })
    }

    const clerk = await clerkClient()
    const pool = getDatabasePool()
    const orgRepo = new OrganizationRepository(pool)
    const pendingInvitationsRepo = new PendingInvitationsRepository(pool)
    
    // Get organization details
    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }
    
    const results = []
    const errors = []

    // Process each email address
    for (const email of emails) {
      try {
        // Create invitation using Clerk API
        // Build the full redirect URL - Clerk requires absolute URLs for invitations
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
        const signInPath = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || '/sign-in'
        const fullRedirectUrl = redirectUrl || `${baseUrl}${signInPath}`
        
        // Validate inputs
        if (!email || !email.includes('@')) {
          throw new Error(`Invalid email format: ${email}`)
        }
        
        if (!orgId) {
          throw new Error('Organization ID is required')
        }
        
        const invitation = await clerk.organizations.createOrganizationInvitation({
          organizationId: orgId,
          emailAddress: email,
          role: 'org:member', // Default Clerk role for invited users
          redirectUrl: fullRedirectUrl,
          publicMetadata: {
            invitedBy: userId,
            invitedAt: new Date().toISOString()
          }
        })
        
        // Store invitation role assignment in our database
        const pendingInvitation = await pendingInvitationsRepo.createPendingInvitation({
          clerk_invitation_id: invitation.id,
          email_address: email,
          organization_id: organization.id,
          assigned_role_id: roleId ? parseInt(roleId) : undefined,
          invited_by_clerk_user_id: userId,
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days from now
        })
        
        results.push({
          email,
          invitationId: invitation.id,
          status: 'success',
          assignedRoleId: roleId ? parseInt(roleId) : null
        })
        } catch (error: any) {
          // Handle specific Clerk errors
          if (error.errors && error.errors.length > 0) {
            const clerkError = error.errors[0]
            
            if (clerkError.code === 'already_a_member_in_organization') {
              results.push({
                email,
                invitationId: null,
                status: 'already_member',
                message: 'User is already a member of the organization'
              })
              continue
            }
            
            if (clerkError.code === 'already_invited') {
              results.push({
                email,
                invitationId: null,
                status: 'already_invited',
                message: 'User already has a pending invitation'
              })
              continue
            }
          }
          
          // Keep detailed error logs
          console.error('Full error details:', JSON.stringify(error, null, 2))
          if (error.errors) {
            console.error('Clerk errors:', error.errors)
          }
          
          errors.push({
            email,
            error: error.message || 'Failed to send invitation',
            status: 'error'
          })
        }
    }

    // Count different status types
    const successCount = results.filter(r => r.status === 'success').length
    const alreadyMemberCount = results.filter(r => r.status === 'already_member').length
    const alreadyInvitedCount = results.filter(r => r.status === 'already_invited').length
    const errorCount = errors.length

    return NextResponse.json({
      success: true,
      message: `Invitations processed: ${successCount} sent, ${alreadyMemberCount} already members, ${alreadyInvitedCount} already invited, ${errorCount} failed`,
      results,
      errors,
      summary: {
        sent: successCount,
        already_member: alreadyMemberCount,
        already_invited: alreadyInvitedCount,
        failed: errorCount
      }
    })

  } catch (error) {
    console.error('Error in invite users API:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: 'Failed to process invitations'
      },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const clerk = await clerkClient()
    
    // Get pending invitations for the organization
    const invitations = await clerk.organizations.getOrganizationInvitationList({
      organizationId: orgId
    })

    return NextResponse.json({
      success: true,
      invitations: invitations.data || []
    })

  } catch (error) {
    console.error('Error fetching invitations:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: 'Failed to fetch invitations'
      },
      { status: 500 }
    )
  }
}
