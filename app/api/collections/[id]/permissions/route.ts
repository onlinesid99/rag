import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { CollectionsRepository } from '@/lib/repositories/collections-repository'
import { CollectionsPermissionsRepository } from '@/lib/repositories/collections-permissions-repository'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { RolesRepository } from '@/lib/repositories/roles-repository'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const resolvedParams = await params
    const collectionId = parseInt(resolvedParams.id)
    if (isNaN(collectionId)) {
      return NextResponse.json({ error: 'Invalid collection ID' }, { status: 400 })
    }

    const { rolePermissions } = await request.json()
    
    if (!rolePermissions || typeof rolePermissions !== 'object') {
      return NextResponse.json({ error: 'Invalid role permissions data' }, { status: 400 })
    }

    const pool = getDatabasePool()
    const collectionsRepo = new CollectionsRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)
    const rolesRepo = new RolesRepository(pool)

    // Verify user and organization
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Verify collection exists and belongs to organization
    const collection = await collectionsRepo.getCollectionById(collectionId)
    if (!collection) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 })
    }

    if (collection.organization_id !== organization.id) {
      return NextResponse.json({ error: 'Collection does not belong to organization' }, { status: 403 })
    }

    // Process role permissions
    const permissionsArrays = Object.values(rolePermissions) as string[][]
    const allPermissions = new Set<string>()
    
    permissionsArrays.forEach((permissions: string[]) => {
      if (Array.isArray(permissions)) {
        permissions.forEach((permission: string) => allPermissions.add(permission))
      }
    })

    // Group permissions by category
    const permissionCategories: Record<string, string[]> = {
      collection: [],
      user: [],
      organization: []
    }

    allPermissions.forEach(permission => {
      if (permission.startsWith('collection_')) {
        permissionCategories.collection.push(permission)
      } else if (permission.startsWith('user_')) {
        permissionCategories.user.push(permission)
      } else if (permission.startsWith('organization_')) {
        permissionCategories.organization.push(permission)
      } else {
        // Default to collection category
        permissionCategories.collection.push(permission)
      }
    })

    // Update permissions for each role
    const roleIds = Object.keys(rolePermissions).map(id => parseInt(id))
    
    for (const roleId of roleIds) {
      const permissions = rolePermissions[roleId] as string[]
      
      if (Array.isArray(permissions)) {
        // Group permissions for this specific role
        const rolePermissionCategories: Record<string, string[]> = {
          collection: [],
          user: [],
          organization: []
        }

        permissions.forEach(permission => {
          if (permission.startsWith('collection_')) {
            rolePermissionCategories.collection.push(permission)
          } else if (permission.startsWith('user_')) {
            rolePermissionCategories.user.push(permission)
          } else if (permission.startsWith('organization_')) {
            rolePermissionCategories.organization.push(permission)
          } else {
            rolePermissionCategories.collection.push(permission)
          }
        })

        // Upsert permissions for this role and collection
        await collectionsPermissionsRepo.upsertCollectionPermissions({
          collection_id: collectionId,
          role_id: roleId,
          permissions: permissions,
          permission_categories: rolePermissionCategories
        })
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Permissions updated successfully'
    })

  } catch (error) {
    console.error('Error updating collection permissions:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const resolvedParams = await params
    const collectionId = parseInt(resolvedParams.id)
    if (isNaN(collectionId)) {
      return NextResponse.json({ error: 'Invalid collection ID' }, { status: 400 })
    }

    const pool = getDatabasePool()
    const collectionsRepo = new CollectionsRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)

    // Verify user and organization
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const organization = await orgRepo.getOrganizationByClerkId(orgId)
    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Verify collection exists and belongs to organization
    const collection = await collectionsRepo.getCollectionById(collectionId)
    if (!collection) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 })
    }

    if (collection.organization_id !== organization.id) {
      return NextResponse.json({ error: 'Collection does not belong to organization' }, { status: 403 })
    }

    // Get all role permissions for this collection
    const rolePermissions = await collectionsPermissionsRepo.getCollectionPermissions(collectionId)

    return NextResponse.json({
      success: true,
      rolePermissions: rolePermissions
    })

  } catch (error) {
    console.error('Error fetching collection permissions:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}