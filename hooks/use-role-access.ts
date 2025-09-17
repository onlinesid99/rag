import { useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'

interface RoleAccessState {
  userRole: string | null
  canSeeEverything: boolean
  canSeeAssignedCollections: boolean
  canSeeSpecificCollections: boolean
  assignedCollections: string[]
  isLoading: boolean
}

// Role hierarchy and permissions
const ROLE_PERMISSIONS = {
  'org:admin': {
    canSeeEverything: true,
    canSeeAssignedCollections: false,
    canSeeSpecificCollections: false,
    description: 'Admin - can see everything'
  },
  'org:owner': {
    canSeeEverything: true,
    canSeeAssignedCollections: false,
    canSeeSpecificCollections: false,
    description: 'Owner - can see everything'
  },
  'org:member': {
    canSeeEverything: false,
    canSeeAssignedCollections: true,
    canSeeSpecificCollections: false,
    description: 'Member - can see assigned collections'
  }
}

export function useRoleAccess(): RoleAccessState {
  const { user, isLoaded } = useUser()
  const [roleAccessState, setRoleAccessState] = useState<RoleAccessState>({
    userRole: null,
    canSeeEverything: false,
    canSeeAssignedCollections: false,
    canSeeSpecificCollections: false,
    assignedCollections: [],
    isLoading: true
  })

  useEffect(() => {
    if (!isLoaded || !user) {
      setRoleAccessState({
        userRole: null,
        canSeeEverything: false,
        canSeeAssignedCollections: false,
        canSeeSpecificCollections: false,
        assignedCollections: [],
        isLoading: !isLoaded
      })
      return
    }

    // Get user's role from organization memberships
    const organizationMemberships = user.organizationMemberships || []
    const currentMembership = organizationMemberships[0] // Get first organization membership
    const userRole = currentMembership?.role || null

    // Get role permissions
    const permissions = ROLE_PERMISSIONS[userRole as keyof typeof ROLE_PERMISSIONS] || {
      canSeeEverything: false,
      canSeeAssignedCollections: false,
      canSeeSpecificCollections: false,
      description: 'Unknown role'
    }

    // For now, assign some default collections based on role
    // In a real app, this would come from your database
    let assignedCollections: string[] = []
    
    if (userRole === 'org:member') {
      // Assign collections based on user's role in the organization
      // This would typically come from your database
      assignedCollections = ['tech-leads', 'developers', 'designers', 'qa']
    }

    console.log('=== ROLE ACCESS DEBUG ===')
    console.log('User Role:', userRole)
    console.log('Permissions:', permissions)
    console.log('Assigned Collections:', assignedCollections)
    console.log('=== END ROLE ACCESS DEBUG ===')

    setRoleAccessState({
      userRole,
      canSeeEverything: permissions.canSeeEverything,
      canSeeAssignedCollections: permissions.canSeeAssignedCollections,
      canSeeSpecificCollections: permissions.canSeeSpecificCollections,
      assignedCollections,
      isLoading: false
    })
  }, [user, isLoaded])

  return roleAccessState
}

// Helper function to check if user can access a specific collection
export function canAccessCollection(
  userRole: string | null,
  collectionName: string,
  assignedCollections: string[]
): boolean {
  const permissions = ROLE_PERMISSIONS[userRole as keyof typeof ROLE_PERMISSIONS]
  
  if (!permissions) return false
  
  // Admin and Owner can see everything
  if (permissions.canSeeEverything) return true
  
  // Members can only see assigned collections
  if (permissions.canSeeAssignedCollections) {
    return assignedCollections.includes(collectionName)
  }
  
  return false
}
