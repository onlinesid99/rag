import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'

const db = getDatabasePool()

export async function GET(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization found' }, { status: 404 })
    }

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

      // Get role hierarchies for the organization
      const hierarchies = await client.query(`
        SELECT 
          rh.id,
          rh.organization_id,
          rh.role_id,
          rh.parent_role_id,
          rh.hierarchy_level,
          rh.display_order,
          rh.created_at,
          rh.updated_at,
          r.name as role_name,
          pr.name as parent_role_name
        FROM role_hierarchies rh
        JOIN roles r ON r.id = rh.role_id
        LEFT JOIN roles pr ON pr.id = rh.parent_role_id
        WHERE rh.organization_id = $1
        ORDER BY rh.display_order, rh.hierarchy_level
      `, [organizationId])

      return NextResponse.json({
        hierarchies: hierarchies.rows
      })
    } finally {
      client.release()
    }

  } catch (error) {
    console.error('Error fetching role hierarchies:', error)
    return NextResponse.json(
      { error: 'Failed to fetch role hierarchies' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: 'No organization found' }, { status: 404 })
    }

    const { role_id, parent_role_id, hierarchy_level, display_order } = await request.json()

    if (!role_id) {
      return NextResponse.json({ error: 'Role ID is required' }, { status: 400 })
    }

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

      // Check if role exists and belongs to the organization
      const roleCheck = await client.query(
        'SELECT id FROM roles WHERE id = $1 AND organization_id = $2',
        [role_id, organizationId]
      )

      if (roleCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Role not found' }, { status: 404 })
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

      // Check if hierarchy entry already exists for this role
      const existingCheck = await client.query(
        'SELECT id FROM role_hierarchies WHERE organization_id = $1 AND role_id = $2',
        [organizationId, role_id]
      )

      if (existingCheck.rows.length > 0) {
        return NextResponse.json({ error: 'Hierarchy entry already exists for this role' }, { status: 400 })
      }

      // Calculate hierarchy level if not provided
      let calculatedHierarchyLevel = hierarchy_level
      if (calculatedHierarchyLevel === undefined || calculatedHierarchyLevel === null) {
        // If no parent, it's level 0 (top level)
        if (!parent_role_id) {
          calculatedHierarchyLevel = 0
        } else {
          // Calculate level based on parent's level + 1
          const parentLevel = await client.query(
            'SELECT hierarchy_level FROM role_hierarchies WHERE organization_id = $1 AND role_id = $2',
            [organizationId, parent_role_id]
          )
          calculatedHierarchyLevel = parentLevel.rows.length > 0 ? parentLevel.rows[0].hierarchy_level + 1 : 1
        }
      }

      // Create the hierarchy entry
      const result = await client.query(`
        INSERT INTO role_hierarchies (
          organization_id, 
          role_id, 
          parent_role_id, 
          hierarchy_level, 
          display_order
        ) VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `, [organizationId, role_id, parent_role_id || null, calculatedHierarchyLevel, display_order || 0])

      const hierarchy = result.rows[0]

      // Get role names for response
      const roleNames = await client.query(`
        SELECT 
          r.name as role_name,
          pr.name as parent_role_name
        FROM roles r
        LEFT JOIN roles pr ON pr.id = $2
        WHERE r.id = $1
      `, [role_id, parent_role_id])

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
    console.error('Error creating role hierarchy:', error)
    return NextResponse.json(
      { error: 'Failed to create role hierarchy' },
      { status: 500 }
    )
  }
}
