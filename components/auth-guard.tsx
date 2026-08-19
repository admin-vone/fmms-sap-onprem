"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useAuthStore } from "@/stores/auth-store"
import { toast } from "sonner"
import { apiClient, ApiError } from "@/lib/api"

const PUBLIC_PATHS = ["/login"]

/** Set when a 401 ends the session; the login page reads it once and toasts. */
export const SESSION_EXPIRED_KEY = "fmms-session-expired"

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { isAuthenticated, isLoading, user } = useAuthStore()
  // 'checking' on the server and on the first client paint, so hydration matches.
  const [bootState, setBootState] = useState<"checking" | "open">("checking")

  // 1. Setup Global Fetch Interceptor
  useEffect(() => {
    const originalFetch = window.fetch;
    
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      
      // Prevent infinite loops on validate
      const isValidateEndpoint = typeof args[0] === 'string' && args[0].includes('/api/auth/validate');
      
      // Catch 401 Unauthorized globally
      if (!isValidateEndpoint && response.status === 401 && !PUBLIC_PATHS.includes(window.location.pathname)) {
        console.log('🚨 [AUTH-GUARD] 401 Unauthorized intercepted locally. Triggering logout.');
        toast.error('Session Expired', {
            description: 'Your session has expired. Please log in again.',
            duration: 5000
        });
        
        useAuthStore.getState().logout();
      }
      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  // 2. Boot check — runs BEFORE any child is allowed to render.
  //
  // `bootState` starts 'checking' on the server AND on the client's first paint, so the two agree
  // and there is no hydration mismatch. It only opens once the token has been validated.
  //
  // Why it must gate rendering: React runs CHILD effects before parent effects, so with children
  // mounted the page fired its own requests first. Measured on a cold load with an expired token:
  // EIGHT endpoints 401'd (tickets, departments, notifications, critical-alerts, sap/enabled...)
  // before the redirect happened — the user saw an empty screen full of failure toasts, then got
  // bounced. Holding the children back means the expired session is discovered before any of it.
  useEffect(() => {
    let isMounted = true;
    const validateToken = async () => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null;
      if (!token || PUBLIC_PATHS.includes(pathname)) {
        if (isMounted) setBootState('open');
        return;
      }

      try {
        await apiClient.get('/auth/validate');
      } catch (err) {
        // Only an explicit 401 ends the session. A network failure must NOT log the user out.
        if (err instanceof ApiError && err.status === 401 && isMounted) {
          console.log('🚨 [AUTH-GUARD] Token validation failed. Triggering logout.');
          // Hand the message to the LOGIN page rather than toasting here: this toast fired on a
          // page that is about to be navigated away from, so it was routinely lost.
          try { sessionStorage.setItem(SESSION_EXPIRED_KEY, '1'); } catch { /* private mode */ }
          useAuthStore.getState().logout();
        } else {
          console.error('Validation error:', err);
        }
      } finally {
        if (isMounted) setBootState('open');
      }
    };

    validateToken();
    return () => { isMounted = false; };
    // Mount only — NOT [pathname]. This guard lives in app/layout.tsx:89 and never unmounts, so
    // keying it on pathname re-ran validation on every navigation, and setIsValidating(true) below
    // swaps {children} for a spinner: the page unmounted and remounted on every route change.
    // Cost was a blank flash between pages, doubled mount-time requests, and every bit of
    // page-local state (scroll position, open filters, half-typed forms) thrown away.
    // Session expiry is still caught — the fetch interceptor above logs out on ANY 401 from any
    // request, which is strictly broader than polling /auth/validate on navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const isPublicPath = PUBLIC_PATHS.includes(pathname)
    
    // Don't redirect while still loading
    if (isLoading || bootState === "checking") {
      return
    }

    // Additional check: If we have token in localStorage but not authenticated, 
    // wait a bit longer for state restoration
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null
    if (token && !isAuthenticated && !isLoading) {
      return
    }

    // If on login page and authenticated, redirect to home
    if (isPublicPath && isAuthenticated) {
      const timer = setTimeout(() => {
        router.replace("/")
      }, 100)
      return () => clearTimeout(timer)
    }

    // If on protected page and not authenticated (and no token), redirect to login
    if (!isPublicPath && !isAuthenticated && !token) {
      const timer = setTimeout(() => {
        router.replace("/login")
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [pathname, isAuthenticated, isLoading, bootState, router])

  // Show loading state while checking auth
  if (isLoading || bootState === "checking") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
        <p className="text-sm text-muted-foreground animate-pulse">
          Checking authentication...
        </p>
      </div>
    )
  }

  return <>{children}</>
} 