import { NextRequest, NextResponse } from "next/server"
import { auth } from '@clerk/nextjs/server'

export const maxDuration = 300 // 5 minutes for query operations

export async function POST(req: NextRequest) {
  try {
    // Get authentication context
    const { userId, orgId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!orgId) {
      return NextResponse.json({ error: "No organization found. Please complete organization setup first." }, { status: 400 })
    }

    const { messages } = await req.json()
    const lastMessage = messages[messages.length - 1]

    if (!lastMessage || lastMessage.role !== "user") {
      return NextResponse.json({ error: "Invalid message format" }, { status: 400 })
    }

    const query = lastMessage.content

    // Get the internal organization ID from database
    let resolved_org_id = null
    try {
      const { getDatabasePool } = await import('@/lib/database')
      const { OrganizationRepository } = await import('@/lib/repositories/organization-repository')
      
      const pool = getDatabasePool()
      const orgRepo = new OrganizationRepository(pool)
      const organization = await orgRepo.getOrganizationByClerkId(orgId)
      
      if (organization) {
        resolved_org_id = organization.id
      } else {
        console.error(`Organization not found for Clerk ID: ${orgId}`)
        return NextResponse.json({ error: "Organization not found" }, { status: 400 })
      }
    } catch (error) {
      console.error("Error resolving organization:", error)
      return NextResponse.json({ error: "Failed to resolve organization" }, { status: 500 })
    }
    
    console.log(`Query API: User ${userId}, Clerk Org ${orgId}, Internal Org ${resolved_org_id}, Query: ${query.substring(0, 50)}...`)

    // Call your RAG backend with user context (no collection needed for tenant-based search)
    const response = await fetch(`${process.env.RAG_API_URL || 'http://localhost:8002'}/api/v1/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-ID': userId, // Pass user ID to backend
      },
      body: JSON.stringify({
        query: query,
        top_k: 10,
        org_id: resolved_org_id,
        user_id: userId
        // No collection parameter - backend will use tenant-based search
      })
    })

    if (!response.ok) {
      throw new Error(`RAG API error: ${response.status}`)
    }

    const result = await response.json()

    // Return the LLM response with chunks data and visualization data
    return NextResponse.json({
      content: result.llm_response,
      chunks: result.chunks || [],
      chunks_found: result.chunks_found || 0,
      visualization_data: result.visualization_data || null,
      sources_used: result.sources_used,
      total_sources_available: result.total_sources_available
    })

  } catch (error) {
    console.error("Query error:", error)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}
