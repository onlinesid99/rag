import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const { collectionName } = await request.json()

    if (!collectionName) {
      return NextResponse.json({ 
        error: "Collection name is required" 
      }, { status: 400 })
    }

    // Call the backend to create the collection
    const response = await fetch(`${process.env.RAG_API_URL || 'http://localhost:8002'}/api/v1/collections/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        collection_name: collectionName
      })
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Failed to create collection: ${response.status} - ${errorText}`)
    }

    const result = await response.json()

    return NextResponse.json({
      success: result.success,
      message: result.message,
      collectionName: result.collection_name
    })

  } catch (error) {
    console.error("Create collection error:", error)
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : "Failed to create collection",
      success: false
    }, { status: 500 })
  }
}
