import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'

const db = getDatabasePool()

export async function PUT(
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
      return NextResponse.json({ error: 'No organization found' }, { status: 404 })
    }

    const hierarchyId = parseInt(params.id)
    const { parent_role_id, hierarchy_level, display_order } = await request.json()

    // Get user's organization
    const client = await db.connect()
    try {
      // Get organization by Clerk ID
      const org = await client.query(
        'SELECT id FROM organizations WHERE clerk_organization_id = $1',
        [orgId]
      )

      if (org.rows.length === 0) {
        return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
      }

      const organizationId = org.rows[0].id

      // Check if hierarchy entry exists and belongs to the organization
      const existingCheck = await client.query(
        'SELECT * FROM role_hierarchies WHERE id = $1 AND organization_id = $2',
        [hierarchyId, organizationId]
      )

      if (existingCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Hierarchy entry not found' }, { status: 404 })
      }

      // Check if parent role exists and belongs to the organization (if provided)
      if (parent_role_id) {
        const parentRoleCheck = await client.query(
          'SELECT id FROM roles WHERE id = $1 AND organization_id = $2',
          [parent_role_id, organizationId]
        )

        if (parentRoleCheck.rows.length === 0) {
          return NextResponse.json({ error: 'Parent role not found' }, { status: 404 })
        }
      }

      // Update the hierarchy entry
      const result = await client.query(`
        UPDATE role_hierarchies 
        SET 
          parent_role_id = COALESCE($1, parent_role_id),
          hierarchy_level = COALESCE($2, hierarchy_level),
          display_order = COALESCE($3, display_order),
          updated_at = NOW()
        WHERE id = $4 AND organization_id = $5
        RETURNING *
      `, [parent_role_id || null, hierarchy_level, display_order, hierarchyId, organizationId])

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Failed to update hierarchy entry' }, { status: 500 })
      }

      const hierarchy = result.rows[0]

      // Get role names for response
      const roleNames = await client.query(`
        SELECT 
          r.name as role_name,
          pr.name as parent_role_name
        FROM roles r
        LEFT JOIN roles pr ON pr.id = $2
        WHERE r.id = $1
      `, [hierarchy.role_id, hierarchy.parent_role_id])

      const hierarchyWithNames = {
        ...hierarchy,
        role_name: roleNames.rows[0]?.role_name,
        parent_role_name: roleNames.rows[0]?.parent_role_name
      }

      return NextResponse.json({
        hierarchy: hierarchyWithNames
      })
    } finally {
      client.release()
    }

  } catch (error) {
    console.error('Error updating role hierarchy:', error)
    return NextResponse.json(
      { error: 'Failed to update role hierarchy' },
      { status: 500 }
    )
  }
}

export async function DELETE(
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
      return NextResponse.json({ error: 'No organization found' }, { status: 404 })
    }

    const hierarchyId = parseInt(params.id)

    // Get user's organization
    const client = await db.connect()
    try {
      // Get organization by Clerk ID
      const org = await client.query(
        'SELECT id FROM organizations WHERE clerk_organization_id = $1',
        [orgId]
      )

      if (org.rows.length === 0) {
        return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
      }

      const organizationId = org.rows[0].id

      // Check if hierarchy entry exists and belongs to the organization
      const existingCheck = await client.query(
        'SELECT * FROM role_hierarchies WHERE id = $1 AND organization_id = $2',
        [hierarchyId, organizationId]
      )

      if (existingCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Hierarchy entry not found' }, { status: 404 })
      }

      // Delete the hierarchy entry
      await client.query(
        'DELETE FROM role_hierarchies WHERE id = $1 AND organization_id = $2',
        [hierarchyId, organizationId]
      )

      return NextResponse.json({
        message: 'Hierarchy entry deleted successfully'
      })
    } finally {
      client.release()
    }

  } catch (error) {
    console.error('Error deleting role hierarchy:', error)
    return NextResponse.json(
      { error: 'Failed to delete role hierarchy' },
      { status: 500 }
    )
  }
}
