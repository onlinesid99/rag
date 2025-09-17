import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { RolesRepository } from '@/lib/repositories/roles-repository'

export async function DELETE(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const roleId = searchParams.get('roleId')

    if (!roleId) {
      return NextResponse.json({ error: 'Role ID is required' }, { status: 400 })
    }

    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)
    const rolesRepo = new RolesRepository(pool)

    // Get user and organization
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Check if role exists and belongs to organization
    const existingRole = await rolesRepo.getRoleById(parseInt(roleId))
    if (!existingRole) {
      return NextResponse.json({ error: 'Role not found' }, { status: 404 })
    }

    if (existingRole.organization_id !== organization.id) {
      return NextResponse.json({ error: 'Role does not belong to this organization' }, { status: 403 })
    }

    // System roles are not shown in the UI, so this check is not needed

    // Check if role is in use
    const roleInUse = await rolesRepo.isRoleInUse(parseInt(roleId))
    if (roleInUse) {
      return NextResponse.json({ error: 'Cannot delete role that is currently assigned to users' }, { status: 409 })
    }

    // Delete the role
    await rolesRepo.deleteRole(parseInt(roleId))

    return NextResponse.json({
      success: true,
      message: 'Role deleted successfully'
    })

  } catch (error) {
    console.error('Error deleting role:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
