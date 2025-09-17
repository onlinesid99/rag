import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { RolesRepository } from '@/lib/repositories/roles-repository'

export async function PUT(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const { roleId, name, description } = await request.json()

    if (!roleId) {
      return NextResponse.json({ error: 'Role ID is required' }, { status: 400 })
    }

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Role name is required' }, { status: 400 })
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
    const existingRole = await rolesRepo.getRoleById(roleId)
    if (!existingRole) {
      return NextResponse.json({ error: 'Role not found' }, { status: 404 })
    }

    if (existingRole.organization_id !== organization.id) {
      return NextResponse.json({ error: 'Role does not belong to this organization' }, { status: 403 })
    }

    // System roles are not shown in the UI, so this check is not needed

    // Check if name conflicts with another role
    const nameConflict = await rolesRepo.getRoleByName(name, organization.id)
    if (nameConflict && nameConflict.id !== roleId) {
      return NextResponse.json({ error: 'Role with this name already exists' }, { status: 409 })
    }

    // Update the role
    const updatedRole = await rolesRepo.updateRole(roleId, {
      name: name.trim(),
      description: description?.trim() || ''
    })

    return NextResponse.json({
      success: true,
      role: updatedRole
    })

  } catch (error) {
    console.error('Error updating role:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
