import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { CollectionsPermissionsRepository } from '@/lib/repositories/collections-permissions-repository'

export async function POST(
  request: NextRequest,
  context: any
) {
  try {
    const params = context?.params as { id: string }
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const { permission } = await request.json()
    const collectionId = parseInt(params.id)

    if (!permission) {
      return NextResponse.json({ error: 'Permission is required' }, { status: 400 })
    }

    if (isNaN(collectionId)) {
      return NextResponse.json({ error: 'Invalid collection ID' }, { status: 400 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)

    // Get user from database
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check if user has admin role (always allow)
    if (user.role === 'admin' || user.role === 'org:admin') {
      return NextResponse.json({ hasPermission: true })
    }

    // Check if user has assigned role and permission
    if (user.assigned_role_id) {
      const hasPermission = await collectionsPermissionsRepo.checkUserPermission(
        collectionId,
        user.assigned_role_id,
        permission
      )
      
      return NextResponse.json({ hasPermission })
    }

    // No assigned role, no permission
    return NextResponse.json({ hasPermission: false })

  } catch (error) {
    console.error('Error checking collection permission:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        hasPermission: false
      },
      { status: 500 }
    )
  }
}
