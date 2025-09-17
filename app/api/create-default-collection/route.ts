import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    // Call the backend to create the default collection
    const response = await fetch(`${process.env.RAG_API_URL || 'http://localhost:8002'}/api/v1/collections/create-default`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      }
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Failed to create default collection: ${response.status} - ${errorText}`)
    }

    const result = await response.json()

    return NextResponse.json({
      success: result.success,
      message: result.message,
      collectionName: result.collection_name
    })

  } catch (error) {
    console.error("Create default collection error:", error)
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : "Failed to create default collection",
      success: false
    }, { status: 500 })
  }
}
