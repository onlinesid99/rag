/**
 * Utility functions for collection management
 */

export interface CreateCollectionResponse {
  success: boolean
  message: string
  collectionName: string
}

/**
 * Create a new collection in Weaviate via the backend
 */
export async function createCollection(collectionName: string): Promise<CreateCollectionResponse> {
  try {
    const response = await fetch('/api/create-collection', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        collectionName: collectionName
      })
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to create collection')
    }

    return await response.json()
  } catch (error) {
    console.error('Error creating collection:', error)
    throw error
  }
}

/**
 * Create the default collection in Weaviate via the backend
 */
export async function createDefaultCollection(): Promise<CreateCollectionResponse> {
  try {
    const response = await fetch('/api/create-default-collection', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      }
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to create default collection')
    }

    return await response.json()
  } catch (error) {
    console.error('Error creating default collection:', error)
    throw error
  }
}

/**
 * Check if a collection exists by trying to create it
 * Returns true if collection exists or was created successfully
 */
export async function ensureCollectionExists(collectionName: string): Promise<boolean> {
  try {
    await createCollection(collectionName)
    return true
  } catch (error) {
    console.warn(`Failed to ensure collection exists: ${collectionName}`, error)
    return false
  }
}
