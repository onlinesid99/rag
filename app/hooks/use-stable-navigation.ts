import { useCallback } from 'react'

export function useStableNavigation() {
  const navigateTo = useCallback((path: string) => {
    // Use window.location.href for more reliable navigation during Fast Refresh
    window.location.href = path
  }, [])

  const navigateWithFallback = useCallback((path: string, fallback?: () => void) => {
    try {
      // Try programmatic navigation first
      if (typeof window !== 'undefined' && window.history) {
        window.history.pushState({}, '', path)
        // Trigger a route change
        window.dispatchEvent(new PopStateEvent('popstate'))
      } else {
        // Fallback to direct navigation
        window.location.href = path
      }
    } catch (error) {
      console.warn('Navigation failed, using fallback:', error)
      if (fallback) {
        fallback()
      } else {
        window.location.href = path
      }
    }
  }, [])

  return { navigateTo, navigateWithFallback }
} 