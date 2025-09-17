import { type NextRequest, NextResponse } from "next/server"
import { auth } from '@clerk/nextjs/server'

export async function GET(request: NextRequest) {
  try {
    // Get authentication context
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: "No organization found" }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const fileId = searchParams.get('file_id')
    const jobId = searchParams.get('job_id')

    if (!fileId && !jobId) {
      return NextResponse.json({ error: 'Either file_id or job_id is required' }, { status: 400 })
    }

    // Call ingestion service status API
    const ingestionApiUrl = process.env.INGESTION_API_URL || 'http://localhost:8000'
    let statusUrl = ''
    
    if (jobId) {
      statusUrl = `${ingestionApiUrl}/api/status/${jobId}`
    } else {
      statusUrl = `${ingestionApiUrl}/api/status/file/${fileId}`
    }

    const response = await fetch(statusUrl, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Status check failed: ${response.status} - ${errorText}`)
    }

    const statusData = await response.json()

    return NextResponse.json(statusData)

  } catch (error) {
    console.error("Ingestion status check error:", error)
    
    let errorMessage = "Failed to check ingestion status"
    if (error instanceof Error) {
      errorMessage = error.message
    }
    
    return NextResponse.json({ 
      error: errorMessage
    }, { status: 500 })
  }
}
