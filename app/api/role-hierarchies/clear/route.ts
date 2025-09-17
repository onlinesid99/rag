import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'

const db = getDatabasePool()

export async function DELETE(request: NextRequest) {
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

      // Delete all hierarchies for the organization
      await client.query(
        'DELETE FROM role_hierarchies WHERE organization_id = $1',
        [organizationId]
      )

      return NextResponse.json({
        message: 'All hierarchies cleared successfully'
      })
    } finally {
      client.release()
    }

  } catch (error) {
    console.error('Error clearing role hierarchies:', error)
    return NextResponse.json(
      { error: 'Failed to clear role hierarchies' },
      { status: 500 }
    )
  }
}
