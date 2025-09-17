import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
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

    // Create user with default role
    const user = await userRepo.createUser({
      clerk_user_id: userId,
      role: 'org:member', // Default Clerk role
      organization_id: orgId
    })

    if (!user) {
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 })
    }

    // Try to get assigned role from invitation metadata
    // This would need to be implemented with Clerk's webhooks or user metadata
    // For now, assign default member role
    const roleResult = await assignDefaultMemberRole(user.id, organization.id)

    console.log(`Created user ${userId} in organization ${orgId} with role assignment result:`, roleResult)

    return NextResponse.json({
      success: true,
      message: 'User created successfully',
      user: user,
      roleAssignment: roleResult
    })

  } catch (error) {
    console.error('Error creating user:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: 'Failed to create user'
      },
      { status: 500 }
    )
  }
}
