import { type NextRequest, NextResponse } from "next/server"
import { auth } from '@clerk/nextjs/server'

export async function POST(request: NextRequest) {
  try {
    // Get authentication context
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: "No organization found" }, { status: 400 })
    }

    const formData = await request.formData()
    const file = formData.get("file") as File
    const roleId = formData.get("role_id") as string

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 })
    }

    if (!roleId) {
      return NextResponse.json({ error: "Role selection is required" }, { status: 400 })
    }

    // Validate file type
    const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 
                         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                         'application/vnd.ms-excel', 'application/msword']
    
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: "Unsupported file type" }, { status: 400 })
    }

    // Resolve organization ID from Clerk orgId to database ID
    const { getDatabasePool } = await import('@/lib/database')
    const pool = getDatabasePool()
    const client = await pool.connect()
    
    let resolvedOrgId: number
    let roleName: string
    
    try {
      const orgResult = await client.query(
        'SELECT id FROM organizations WHERE clerk_organization_id = $1',
        [orgId]
      )
      
      if (orgResult.rows.length === 0) {
        return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
      }
      
      resolvedOrgId = orgResult.rows[0].id
      
      // Resolve role ID to role name
      const roleResult = await client.query(
        'SELECT name FROM roles WHERE id = $1 AND organization_id = $2',
        [parseInt(roleId), resolvedOrgId]
      )
      
      if (roleResult.rows.length === 0) {
        return NextResponse.json({ error: 'Role not found' }, { status: 404 })
      }
      
      roleName = roleResult.rows[0].name
      
    } finally {
      client.release()
    }

    // Convert file to buffer for upload
    const buffer = await file.arrayBuffer()
    const fileBlob = new Blob([buffer], { type: file.type })

    // Create form data for RAG backend
    const ragFormData = new FormData()
    ragFormData.append('file', fileBlob, file.name)
    
    // Build query parameters for role and organization information
    const queryParams = new URLSearchParams({
      org_id: resolvedOrgId.toString(),
      role: roleName,
      uploader_id: userId
    })

    // Upload to RAG backend with user context
    const response = await fetch(`${process.env.INGESTION_API_URL || 'http://localhost:8000'}/api/files/upload?${queryParams}`, {
      method: 'POST',
      headers: {
        'X-User-ID': userId, // Pass user ID to backend
      },
      body: ragFormData
    })

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.status}`)
    }

    const result = await response.json()

    return NextResponse.json({
      jobId: result.job_id,
      status: result.status,
      message: result.message,
      filename: result.filename,
      file_type: result.file_type
    })

  } catch (error) {
    console.error("Upload error:", error)
    return NextResponse.json({ error: "Failed to upload file" }, { status: 500 })
  }
}
