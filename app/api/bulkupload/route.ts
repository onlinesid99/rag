import { type NextRequest, NextResponse } from "next/server"
import { auth } from '@clerk/nextjs/server'

export const maxDuration = 300 // Vercel Hobby max (5 minutes)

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
    const files = formData.getAll('files') as File[]
    const collectionName = formData.get('collection_name') as string
    const createNewCollection = formData.get('create_new_collection') === 'true'
    const roleId = formData.get('role_id') as string

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 })
    }

    if (!roleId) {
      return NextResponse.json({ error: 'Role selection is required' }, { status: 400 })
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

    // Build query parameters for role and organization information
    const queryParams = new URLSearchParams({
      org_id: resolvedOrgId.toString(),
      role: roleName,
      uploader_id: userId
    })

    // Create FormData for RAG backend
    const ragFormData = new FormData()
    
    // Add files
    for (const file of files) {
      ragFormData.append('files', file)
    }

    // Add collection settings
    if (collectionName) {
      ragFormData.append('collection_name', collectionName)
    }
    ragFormData.append('create_new_collection', createNewCollection.toString())
    
    // Upload to RAG backend with timeout within Vercel Hobby limit
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 290000) // ~4.8 minutes
    
    try {
    const response = await fetch(`${process.env.INGESTION_API_URL || 'http://localhost:8000'}/api/files/upload-multiple?${queryParams}`, {
      method: 'POST',
        body: ragFormData,
        signal: controller.signal
    })

      clearTimeout(timeoutId)

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Bulk upload failed: ${response.status} - ${errorText}`)
    }

    const result = await response.json()

    return NextResponse.json({
      batchId: result.batch_id,
      totalFiles: result.total_files,
      uploadedFiles: result.uploaded_files,
      failedFiles: result.failed_files,
      message: result.message
    })
    } catch (fetchError) {
      clearTimeout(timeoutId)
      throw fetchError
    }

  } catch (error) {
    console.error("Bulk upload error:", error)
    
    // Provide specific error messages for timeout
    let errorMessage = "Failed to upload files"
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        errorMessage = "Upload timed out after ~5 minutes - file may be too large or server is processing. Please try with fewer/smaller files or try again later."
      } else {
        errorMessage = error.message
      }
    }
    
    return NextResponse.json({ 
      error: errorMessage,
      retryAfter: 300 // Suggest retry after 5 minutes
    }, { status: 500 })
  }
} 