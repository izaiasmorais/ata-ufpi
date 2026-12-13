export const PATHS = {
  home: '/',
  login: '/login',
  signup: '/signup',
  meetings: '/meetings',
  record: '/record',
} as const

export function meetingPath(id: string): string {
  return `${PATHS.meetings}/${encodeURIComponent(id)}`
}

export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return PATHS.home
  }
  return value
}

export function loginPath(next?: string, expired = false): string {
  const params = new URLSearchParams()
  const target = safeNext(next)
  if (target !== PATHS.home && target !== PATHS.login && target !== PATHS.signup) {
    params.set('next', target)
  }
  if (expired) {
    params.set('expired', '1')
  }
  const query = params.toString()
  return query ? `${PATHS.login}?${query}` : PATHS.login
}
