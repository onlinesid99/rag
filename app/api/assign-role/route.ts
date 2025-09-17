import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { assignUserToRole, assignDefaultMemberRole } from '@/lib/role-assignment'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'

export async function POST(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const { userEmail, roleId } = await request.json()

    if (!userEmail) {
      return NextResponse.json({ error: 'User email is required' }, { status: 400 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)

    // Get the user by email (assuming they just signed up)
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Get organization
    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    let result

    if (roleId) {
      // Assign specific role
      result = await assignUserToRole(user.id, roleId, organization.id)
    } else {
      // Assign default member role
      result = await assignDefaultMemberRole(user.id, organization.id)
    }

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: result.message
      })
    } else {
      return NextResponse.json({
        success: false,
        error: result.message
      }, { status: 400 })
    }

  } catch (error) {
    console.error('Error assigning role:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: 'Failed to assign role'
      },
      { status: 500 }
    )
  }
}
