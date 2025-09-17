import { useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'

interface UserPermissions {
  canManageCollections: boolean
  canManageRoles: boolean
  canInviteUsers: boolean
  isLoading: boolean
}

export function usePermissions(): UserPermissions {
  const { user, isLoaded } = useUser()
  const [permissions, setPermissions] = useState<UserPermissions>({
    canManageCollections: false,
    canManageRoles: false,
    canInviteUsers: false,
    isLoading: true
  })

  useEffect(() => {
    if (!isLoaded || !user) {
      setPermissions({
        canManageCollections: false,
        canManageRoles: false,
        canInviteUsers: false,
        isLoading: !isLoaded
      })
      return
    }

    // Check permissions from database
    const checkPermissions = async () => {
      try {
        // Check if user is admin (has admin role in any organization)
        const isAdmin = user.organizationMemberships?.some(
          membership => membership.role === 'admin' || membership.role === 'org:admin'
        ) || false

        // If admin, grant all permissions
        if (isAdmin) {
          setPermissions({
            canManageCollections: true,
            canManageRoles: true,
            canInviteUsers: true,
            isLoading: false
          })
          return
        }

        // For non-admin users, check database permissions
        const response = await fetch('/api/user-permissions')
        if (response.ok) {
          const data = await response.json()
          setPermissions({
            canManageCollections: data.canManageCollections || false,
            canManageRoles: data.canManageRoles || false,
            canInviteUsers: data.canInviteUsers || false,
            isLoading: false
          })
        } else {
          // If API fails, default to no permissions
          setPermissions({
            canManageCollections: false,
            canManageRoles: false,
            canInviteUsers: false,
            isLoading: false
          })
        }
      } catch (error) {
        console.error('Error checking permissions:', error)
        setPermissions({
          canManageCollections: false,
          canManageRoles: false,
          canInviteUsers: false,
          isLoading: false
        })
      }
    }

    checkPermissions()

  }, [user, isLoaded])

  return permissions
}

/**
 * Check if user has specific permission for a collection
 */
export async function checkCollectionPermission(
  collectionId: number, 
  permission: string
): Promise<boolean> {
  try {
    const response = await fetch(`/api/collections/${collectionId}/permissions/check`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ permission })
    })

    if (response.ok) {
      const data = await response.json()
      return data.hasPermission || false
    }
    
    return false
  } catch (error) {
    console.error('Error checking collection permission:', error)
    return false
  }
}
