import { type NextRequest, NextResponse } from "next/server"

export const maxDuration = 30 // 30 seconds for status checks

export async function GET(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  try {
    const { jobId } = await params

    // Check status from RAG backend
    const response = await fetch(`${process.env.INGESTION_API_URL || 'http://localhost:8000'}/api/status/${jobId}`)

    if (!response.ok) {
      throw new Error(`Status check failed: ${response.status}`)
    }

    const result = await response.json()

    return NextResponse.json({
      jobId: result.job_id,
      status: result.status,
      filename: result.filename,
      file_type: result.file_type,
      chunks_created: result.chunks_created,
      processing_time: result.processing_time,
      pages_extracted: result.pages_extracted,
      error_message: result.error_message
    })

  } catch (error) {
    console.error("Status check error:", error)
    return NextResponse.json({ error: "Failed to check status" }, { status: 500 })
  }
}
