import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDatabasePool } from '@/lib/database'
import { UserRepository } from '@/lib/repositories/user-repository'
import { CollectionsRepository } from '@/lib/repositories/collections-repository'

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get database connection
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const collectionsRepo = new CollectionsRepository(pool)

    // Get user from database
    const user = await userRepo.getUserByClerkId(userId)
    
    if (!user) {
      return NextResponse.json({ 
        error: 'User not found. Please complete organization setup first.',
        collections: []
      }, { status: 404 })
    }

    // Get user's collections (using new system that considers permissions)
    const userCollections = await collectionsRepo.getCollectionsByUser(user.id)

    // Format collections for frontend (remove access_level display)
    const collections = userCollections.map(collection => ({
      id: collection.id,
      name: collection.name,
      created_at: collection.created_at
    }))

    return NextResponse.json({
      success: true,
      collections: collections,
      defaultCollection: collections.length > 0 ? collections[0].name : null
    })

  } catch (error) {
    console.error('Error fetching user collections:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        collections: []
      },
      { status: 500 }
    )
  }
}
