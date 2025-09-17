import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { CollectionsPermissionsRepository } from '@/lib/repositories/collections-permissions-repository'

export async function GET(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({
        canManageCollections: false,
        canManageRoles: false,
        canInviteUsers: false
      })
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)

    // Get user from database
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({
        canManageCollections: false,
        canManageRoles: false,
        canInviteUsers: false
      })
    }

    // Check if user has assigned role
    if (!user.assigned_role_id) {
      return NextResponse.json({
        canManageCollections: false,
        canManageRoles: false,
        canInviteUsers: false
      })
    }

    // Get all collections for this organization to check permissions
    const collections = await pool.query(`
      SELECT id FROM collections 
      WHERE organization_id = (
        SELECT id FROM organizations 
        WHERE clerk_organization_id = $1
      )
    `, [orgId])

    let canManageCollections = false

    // Check permissions for each collection - only look for collection_manage
    for (const collection of collections.rows) {
      try {
        // Check collection_manage permission
        const hasManagePermission = await collectionsPermissionsRepo.checkUserPermission(
          collection.id,
          user.assigned_role_id,
          'collection_manage'
        )
        
        if (hasManagePermission) {
          canManageCollections = true
          break // If user has manage permission for any collection, they can manage collections
        }

      } catch (error) {
        console.error(`Error checking permissions for collection ${collection.id}:`, error)
      }
    }

    return NextResponse.json({
      canManageCollections,
      canManageRoles: false, // Not implemented yet
      canInviteUsers: false  // Not implemented yet
    })

  } catch (error) {
    console.error('Error checking user permissions:', error)
    return NextResponse.json(
      { 
        canManageCollections: false,
        canManageRoles: false,
        canInviteUsers: false
      },
      { status: 500 }
    )
  }
}
