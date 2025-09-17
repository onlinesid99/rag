import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { CollectionsRepository } from '@/lib/repositories/collections-repository'
import { RolesRepository } from '@/lib/repositories/roles-repository'
import { CollectionsPermissionsRepository } from '@/lib/repositories/collections-permissions-repository'

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { organizationName, collectionName, userRole, organizationId } = body

    if (!organizationName || !collectionName) {
      return NextResponse.json(
        { error: 'Organization name and collection name are required' },
        { status: 400 }
      )
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)
    const collectionsRepo = new CollectionsRepository(pool)
    const rolesRepo = new RolesRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)

    // Check if user already exists
    const existingUser = await userRepo.getUserByClerkId(userId)
    
    // Check if organization already exists
    const existingOrg = await orgRepo.getOrganizationByClerkId(organizationId)

    let user, organization

    // Save/Update user details
    if (existingUser) {
      user = await userRepo.updateUser(userId, {
        role: userRole || 'admin',
        organization_id: organizationId
      })
    } else {
      user = await userRepo.createUser({
        clerk_user_id: userId,
        role: userRole || 'admin',
        organization_id: organizationId
      })
    }

    // Save/Update organization details
    if (existingOrg) {
      organization = await orgRepo.updateOrganization(organizationId, {
        name: organizationName,
        default_collection_name: collectionName
      })
    } else {
      organization = await orgRepo.createOrganization({
        clerk_organization_id: organizationId,
        name: organizationName,
        default_collection_name: collectionName
      })
    }

    // Ensure user and organization exist
    if (!user) {
      return NextResponse.json({ error: 'Failed to create or update user' }, { status: 500 })
    }
    
    if (!organization) {
      return NextResponse.json({ error: 'Failed to create or update organization' }, { status: 500 })
    }

    // Create the default collection
    const collection = await collectionsRepo.createCollection({
      name: collectionName,
      description: `Default collection for ${organizationName}`,
      organization_id: organization.id,
      created_by: user.id,
      user_id: user.id,
      weaviate_created: false,
      access_level: 'admin'
    })

    // Ensure Weaviate collection exists (multi-tenant enabled)
    try {
      const ragApiUrl = process.env.RAG_API_URL || 'http://localhost:8002'
      const resp = await fetch(`${ragApiUrl}/api/v1/collections/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collection_name: collectionName })
      })
      if (!resp.ok) {
        const txt = await resp.text()
        console.error('Failed to create Weaviate collection:', resp.status, txt)
      } else {
        console.log('Weaviate collection ensured for org:', collectionName)
      }
    } catch (weaviateErr) {
      console.error('Error ensuring Weaviate collection:', weaviateErr)
    }

    // Create default "member" role for the organization
    let memberRole = null
    try {
      // Check if member role already exists
      const existingMemberRole = await rolesRepo.getRoleByName('member', organization.id)
      console.log('Checking for existing member role:', existingMemberRole)
      
      if (!existingMemberRole) {
        // Create the default member role
        memberRole = await rolesRepo.createRole({
          name: 'member',
          description: 'Default member role with basic read permissions',
          organization_id: organization.id,
          is_system_role: true
        })
        
        console.log('Created default member role:', memberRole)
        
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
        
        console.log('Assigned permissions to member role for collection:', collection.id)
      } else {
        memberRole = existingMemberRole
        console.log('Member role already exists:', memberRole)
      }
    } catch (roleError) {
      console.error('Error creating member role:', roleError)
      // Don't fail the entire setup if role creation fails
    }

    console.log('Saved user:', user)
    console.log('Saved organization:', organization)
    console.log('Created collection:', collection)

    return NextResponse.json({
      success: true,
      message: 'Organization setup completed successfully',
      user: {
        id: user.id,
        clerk_user_id: user.clerk_user_id,
        role: user.role,
        organization_id: user.organization_id,
        assigned_collections: user.assigned_collections,
        created_at: user.created_at,
        updated_at: user.updated_at
      },
      organization: {
        id: organization.id,
        clerk_organization_id: organization.clerk_organization_id,
        name: organization.name,
        default_collection_name: organization.default_collection_name,
        created_at: organization.created_at,
        updated_at: organization.updated_at
      },
      collection: {
        id: collection.id,
        name: collection.name,
        description: collection.description,
        organization_id: collection.organization_id,
        created_by: collection.created_by,
        user_id: collection.user_id,
        weaviate_created: collection.weaviate_created,
        created_at: collection.created_at
      }
    })

  } catch (error) {
    console.error('Error in setup-organization API:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// Get user and organization details
export async function GET() {
  try {
    const { userId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const orgRepo = new OrganizationRepository(pool)

    const user = await userRepo.getUserByClerkId(userId)
    const organization = user ? await orgRepo.getOrganizationByClerkId(user.organization_id) : null

    return NextResponse.json({
      user: user ? {
        id: user.id,
        clerk_user_id: user.clerk_user_id,
        role: user.role,
        organization_id: user.organization_id,
        assigned_collections: user.assigned_collections,
        created_at: user.created_at,
        updated_at: user.updated_at
      } : null,
      organization: organization ? {
        id: organization.id,
        clerk_organization_id: organization.clerk_organization_id,
        name: organization.name,
        default_collection_name: organization.default_collection_name,
        created_at: organization.created_at,
        updated_at: organization.updated_at
      } : null
    })

  } catch (error) {
    console.error('Error fetching user/org details:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
