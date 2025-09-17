import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { RolesRepository } from '@/lib/repositories/roles-repository'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'

export async function GET(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      // Return empty roles array if no organization
      return NextResponse.json({
        success: true,
        roles: []
      })
    }

    // Get database connection
    const pool = getDatabasePool()
    const rolesRepo = new RolesRepository(pool)
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)

    // Get user and organization info
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Get all database roles (both custom and system roles)
    const dbRoles = await rolesRepo.getRolesByOrganization(organization.id)
    
    // Return only database roles (no Clerk roles)
    const allRoles = dbRoles.map(role => ({
      id: role.id,
      name: role.name,
      description: role.description,
      organization_id: role.organization_id,
      is_system_role: role.is_system_role,
      created_at: role.created_at,
      source: 'database'
    }))
    
    return NextResponse.json({
      success: true,
      roles: allRoles
    })

  } catch (error) {
    console.error('Error fetching roles:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        roles: []
      },
      { status: 500 }
    )
  }
}
