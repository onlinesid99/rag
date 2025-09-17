import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { CollectionsPermissionsRepository } from '@/lib/repositories/collections-permissions-repository'

export async function GET(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const pool = getDatabasePool()
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)

    // Always provide comprehensive permission categories
    // This ensures the permission matrix always shows all available permissions
    const categories = {
      collection: [
        'collection_manage',
        'collection_read', 
        'collection_share',
        'collection_write',
        'collection_delete'
      ],
      user: [
        'user_invite',
        'user_manage',
        'user_view',
        'user_edit',
        'user_delete'
      ],
      organization: [
        'organization_billing',
        'organization_manage',
        'organization_settings',
        'organization_members'
      ]
    }

    // Convert to array format for frontend
    const categoriesArray = Object.entries(categories).map(([name, permissions]) => ({
      name,
      permissions: permissions.sort()
    }))

    return NextResponse.json({
      success: true,
      categories: categoriesArray
    })

  } catch (error) {
    console.error('Error fetching permissions:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        categories: []
      },
      { status: 500 }
    )
  }
}
