import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import type { createBrowserRouter } from 'react-router'
import { ApiError, getMe, setUnauthenticatedHandler } from '@/api/client.ts'
import type { User } from '@/api/types.ts'
import { PATHS, loginPath } from '@/lib/paths.ts'
import { queryKeys } from '@/lib/queryKeys.ts'

let signingOut = false

export function markSigningOut() {
  signingOut = true
}

export function isSigningOut(): boolean {
  return signingOut
}

async function fetchCurrentUser(): Promise<User | null> {
  try {
    return await getMe()
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null
    }
    throw error
  }
}

export function useCurrentUserQuery() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useCurrentUser(): User | null {
  return useCurrentUserQuery().data ?? null
}

export function useSetCurrentUser() {
  const queryClient = useQueryClient()
  return (user: User | null) => {
    if (user) {
      signingOut = false
    }
    queryClient.setQueryData(queryKeys.me, user)
  }
}

type AppRouter = ReturnType<typeof createBrowserRouter>

export function clearSession(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== queryKeys.me[0] })
  queryClient.setQueryData(queryKeys.me, null)
}

export function registerSessionExpiry(router: Pick<AppRouter, 'navigate' | 'state'>, queryClient: QueryClient) {
  setUnauthenticatedHandler(() => {
    const { pathname, search } = router.state.location
    clearSession(queryClient)
    if (pathname !== PATHS.login && pathname !== PATHS.signup) {
      void router.navigate(loginPath(`${pathname}${search}`, true), { replace: true })
    }
  })
}
