import { type NextRequest, NextResponse } from "next/server"

export const maxDuration = 60 // 1 minute for batch status checks

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  try {
    const { batchId } = await params

    if (!batchId) {
      return NextResponse.json({ error: "Batch ID is required" }, { status: 400 })
    }

    // Fetch batch status from RAG backend
    const response = await fetch(`${process.env.INGESTION_API_URL || 'http://localhost:8000'}/batch-status/${batchId}`)

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Batch status check failed: ${response.status} - ${errorText}`)
    }

    const result = await response.json()

    return NextResponse.json({
      batchId: result.batch_id,
      totalJobs: result.total_jobs,
      completedJobs: result.completed_jobs,
      failedJobs: result.failed_jobs,
      queuedJobs: result.queued_jobs,
      processingJobs: result.processing_jobs,
      jobs: result.jobs
    })

  } catch (error) {
    console.error("Batch status error:", error)
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : "Failed to get batch status" 
    }, { status: 500 })
  }
} 