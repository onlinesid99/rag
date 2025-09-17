import { NextRequest, NextResponse } from 'next/server'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { PendingInvitationsRepository } from '@/lib/repositories/pending-invitations-repository'
import { assignUserToRole, assignDefaultMemberRole } from '@/lib/role-assignment'

export async function POST(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)
    const pendingInvitationsRepo = new PendingInvitationsRepository(pool)

    // Check if user already exists
    const existingUser = await userRepo.getUserByClerkId(userId)
    if (existingUser) {
      return NextResponse.json({
        success: true,
        message: 'User already exists',
        user: existingUser
      })
    }

    // Get organization
    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Get user from Clerk to check for invitation metadata
    // Get user's email to look up pending invitation
    let assignedRoleId: number | undefined = undefined
    try {
      const { clerkClient: dynamicClerkClient } = await import('@clerk/nextjs/server')
      const clerk = await dynamicClerkClient()
      const clerkUser = await clerk.users.getUser(userId)
      
      // Get user's primary email address
      const primaryEmail = clerkUser.emailAddresses.find(email => email.id === clerkUser.primaryEmailAddressId)
      
      if (primaryEmail) {
        // Look up pending invitation by email
        const pendingInvitation = await pendingInvitationsRepo.getPendingInvitationByEmail(
          primaryEmail.emailAddress,
          organization.id
        )
        
        if (pendingInvitation && pendingInvitation.assigned_role_id) {
          assignedRoleId = pendingInvitation.assigned_role_id
          
          // Mark invitation as accepted
          await pendingInvitationsRepo.acceptInvitation(pendingInvitation.clerk_invitation_id)
          
          console.log(`Found pending invitation for ${primaryEmail.emailAddress} with role ID ${assignedRoleId}`)
        }
      }
    } catch (error) {
      console.error('Error fetching user from Clerk or looking up invitation:', error)
      // Continue without role assignment if lookup fails
    }

    // Create user with default role
    const user = await userRepo.createUser({
      clerk_user_id: userId,
      role: 'org:member', // Default Clerk role
      organization_id: orgId,
      assigned_role_id: assignedRoleId || undefined
    })

    if (!user) {
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 })
    }

    // Assign role based on invitation metadata or default
    let roleResult
    if (assignedRoleId) {
      roleResult = await assignUserToRole(user.id, assignedRoleId, organization.id)
    } else {
      roleResult = await assignDefaultMemberRole(user.id, organization.id)
    }

    return NextResponse.json({
      success: true,
      message: 'User created and role assigned successfully',
      user: user,
      roleAssignment: roleResult
    })

  } catch (error) {
    console.error('Error syncing user:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: 'Failed to sync user'
      },
      { status: 500 }
    )
  }
}
