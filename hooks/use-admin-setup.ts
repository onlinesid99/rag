import { useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'

interface AdminSetupState {
  isAdmin: boolean
  needsOrgSetup: boolean
  needsAwsSetup: boolean
  isLoading: boolean
  user: any
}

export function useAdminSetup(): AdminSetupState {
  const { user, isLoaded } = useUser()
  const [adminSetupState, setAdminSetupState] = useState<AdminSetupState>({
    isAdmin: false,
    needsOrgSetup: false,
    needsAwsSetup: false,
    isLoading: true,
    user: null
  })

  useEffect(() => {
    if (!isLoaded || !user) {
      setAdminSetupState({
        isAdmin: false,
        needsOrgSetup: false,
        needsAwsSetup: false,
        isLoading: !isLoaded,
        user: null
      })
      return
    }

    // Sync user to database when they sign in
    const syncUserToDatabase = async () => {
      try {
        const response = await fetch('/api/sync-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        })
        
        if (!response.ok) {
          console.error('Failed to sync user to database:', await response.text())
        }
      } catch (error) {
        console.error('Error syncing user to database:', error)
      }
    }

    // Call sync function
    syncUserToDatabase()

    // Check if user has admin role in any organization
    const isAdmin = user.organizationMemberships?.some(
      membership => membership.role === 'admin' || membership.role === 'org:admin'
    ) || false

    // Check if organization setup has been completed or skipped
    const orgSetupCompleted = user.unsafeMetadata?.orgSetupCompleted === true
    const orgSetupSkipped = user.unsafeMetadata?.orgSetupSkipped === true

    // Check if AWS setup has been completed or skipped
    const awsSetupCompleted = user.unsafeMetadata?.awsSetupCompleted === true
    const awsSetupSkipped = user.unsafeMetadata?.awsSetupSkipped === true

    // Admin users need org setup if not completed and not skipped
    const needsOrgSetup = isAdmin && !orgSetupCompleted && !orgSetupSkipped

    // Admin users need AWS setup if org setup is done but AWS setup is not
    const needsAwsSetup = isAdmin && (orgSetupCompleted || orgSetupSkipped) && !awsSetupCompleted && !awsSetupSkipped

    setAdminSetupState({
      isAdmin,
      needsOrgSetup,
      needsAwsSetup,
      isLoading: false,
      user
    })
  }, [user, isLoaded])

  return adminSetupState
}

export async function completeAwsSetup(userId: string) {
  try {
    // This would typically call your backend API to update Clerk metadata
    // For now, we'll just return a success
    return { success: true }
  } catch (error) {
    console.error('Failed to complete AWS setup:', error)
    return { success: false, error }
  }
}
