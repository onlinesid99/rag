import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { CollectionsRepository } from '@/lib/repositories/collections-repository'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { RolesRepository } from '@/lib/repositories/roles-repository'
import { CollectionsPermissionsRepository } from '@/lib/repositories/collections-permissions-repository'

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const collectionsRepo = new CollectionsRepository(pool)
    const userRepo = new UserRepository(pool)

    // Get user from database to get their ID
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found. Please complete organization setup first.' }, { status: 404 })
    }

    // Get user's collections
    const collections = await collectionsRepo.getCollectionsByUser(user.id)

    return NextResponse.json({
      success: true,
      collections: collections
    })

  } catch (error) {
    console.error('Error fetching collections:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        collections: []
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { name, description } = await request.json()

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Collection name is required' }, { status: 400 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const collectionsRepo = new CollectionsRepository(pool)
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)
    const rolesRepo = new RolesRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)

    // Get user from database to get their organization and ID
    const user = await userRepo.getUserByClerkId(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found. Please complete organization setup first.' }, { status: 404 })
    }

    // Get the actual organization ID from the organizations table
    const organization = await orgRepo.getOrganizationByClerkId(user.organization_id)
    if (!organization) {
      console.error('Organization not found for clerk_organization_id:', user.organization_id)
      return NextResponse.json({ 
        error: 'User organization not found. Please complete organization setup first.' 
      }, { status: 400 })
    }

    // Check if collection already exists
    const existingCollection = await collectionsRepo.getCollectionByName(name)
    if (existingCollection) {
      return NextResponse.json({ error: 'Collection with this name already exists' }, { status: 409 })
    }

    // Create collection
    const collection = await collectionsRepo.createCollection({
      name: name.trim(),
      description: description?.trim(),
      organization_id: organization.id,
      created_by: user.id,
      user_id: user.id,
      weaviate_created: false,
      access_level: 'admin'
    })

    // Assign member role permissions to the new collection
    try {
      // Find the member role for this organization
      const memberRole = await rolesRepo.getRoleByName('member', organization.id)
      
      if (memberRole) {
        // Assign basic permissions to the member role for this collection
        await collectionsPermissionsRepo.upsertCollectionPermissions({
          collection_id: collection.id,
          role_id: memberRole.id,
          permissions: ['collection_read', 'user_view'],
          permission_categories: {
            collection: ['collection_read'],
            user: ['user_view']
          }
        })
        
        console.log('Assigned member role permissions to new collection:', collection.id)
      } else {
        console.warn('Member role not found for organization:', organization.id)
      }
    } catch (roleError) {
      console.error('Error assigning member role permissions:', roleError)
      // Don't fail collection creation if role assignment fails
    }

    return NextResponse.json({
      success: true,
      collection: collection
    })

  } catch (error) {
    console.error('Error creating collection:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}