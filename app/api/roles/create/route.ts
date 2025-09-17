import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { OrganizationRepository } from '@/lib/repositories/organization-repository'
import { RolesRepository } from '@/lib/repositories/roles-repository'

export async function POST(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization selected' }, { status: 400 })
    }

    const { name, description } = await request.json()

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

    // Check if role already exists
    const existingRole = await rolesRepo.getRoleByName(name, organization.id)
    if (existingRole) {
      return NextResponse.json({ error: 'Role with this name already exists' }, { status: 409 })
    }

    // Create the role
    const role = await rolesRepo.createRole({
      name: name.trim(),
      description: description?.trim() || '',
      organization_id: organization.id,
      is_system_role: false
    })

    // Create Weaviate tenant for this role in org's default collection
    try {
      const ragApiUrl = process.env.RAG_API_URL || 'http://localhost:8002'
      const collectionName = organization.default_collection_name
      const tenantId = `${organization.id}-${name.trim().toLowerCase().replace(/\s+/g, '-').replace(/_/g, '-')}`
      const resp = await fetch(`${ragApiUrl}/api/v1/collections/tenants/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collection_name: collectionName, tenant_id: tenantId })
      })
      if (!resp.ok) {
        const txt = await resp.text()
        console.error('Failed to create Weaviate tenant:', resp.status, txt)
      } else {
        console.log('Created Weaviate tenant for role:', tenantId)
      }
    } catch (tenantErr) {
      console.error('Error creating Weaviate tenant for role:', tenantErr)
    }

    return NextResponse.json({
      success: true,
      role: role
    })

  } catch (error) {
    console.error('Error creating role:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
