import { ownOrderIds } from '../components/NewOrderPopups'
/** Thin wrapper around fetch for the RMS backend. */

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:8090/v1/api'

const TOKEN_KEY = 'rms_admin_token'
const NAME_KEY = 'rms_admin_name'

/** Platform-owner (Restro Park staff) session, kept separate from restaurant admin logins. */
const P_TOKEN_KEY = 'rms_platform_token'
const P_NAME_KEY = 'rms_platform_name'
export const platformSession = {
  get token() {
    return localStorage.getItem(P_TOKEN_KEY)
  },
  get name() {
    return localStorage.getItem(P_NAME_KEY)
  },
  save(token: string, name: string) {
    localStorage.setItem(P_TOKEN_KEY, token)
    localStorage.setItem(P_NAME_KEY, name)
  },
  clear() {
    localStorage.removeItem(P_TOKEN_KEY)
    localStorage.removeItem(P_NAME_KEY)
  },
}

const isPlatformPath = (path: string) => path.startsWith('/platform') || path.startsWith('/main/employee')

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY)
  },
  get name() {
    return localStorage.getItem(NAME_KEY)
  },
  save(token: string, name: string) {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(NAME_KEY, name)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(NAME_KEY)
  },
}

export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Called when the server says the login is no longer valid (set by AuthProvider). */
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}
let onPlatformUnauthorized: (() => void) | null = null
export function setPlatformUnauthorizedHandler(handler: (() => void) | null) {
  onPlatformUnauthorized = handler
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export async function api<T>(
  path: string,
  options: { method?: Method; body?: unknown; query?: Record<string, string | number | undefined> } = {},
): Promise<T> {
  const url = new URL(API_BASE_URL + path)
  for (const [k, v] of Object.entries(options.query ?? {})) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
  }

  // X-Client tells the server this is the admin panel: its orders and bills use terminal T1
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Client': 'admin-web' }
    const platform = isPlatformPath(path)
  const token = platform ? platformSession.token : session.token
  if (token) headers.Authorization = `Bearer ${token}`

  let body: BodyInit | undefined
  if (options.body instanceof FormData) {
    body = options.body // browser sets the multipart boundary
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let res: Response
  try {
    res = await fetch(url, { method: options.method ?? 'GET', headers, body })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection.')
  }

  const text = await res.text()
  let data: unknown = undefined
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!res.ok) {
    const err = (data && typeof data === 'object' ? data : {}) as { message?: string; code?: string; error?: string }
        const isLoginCall = path.startsWith('/users/login') || path.startsWith('/main/employee/auth')
    if (res.status === 401 && !isLoginCall) (platform ? onPlatformUnauthorized : onUnauthorized)?.()
    throw new ApiError(
      res.status,
      err.message ?? err.error ?? (res.status === 401 ? 'Your session has expired. Please log in again.' : `Request failed (${res.status})`),
      err.code,
    )
  }
  // An order made here doesn't need a "new order" pop-up here
  if (path === '/orders' && (options.method ?? 'GET') === 'POST' && data && typeof data === 'object' && 'id' in data) {
    ownOrderIds.add(Number((data as { id: unknown }).id))
  }
  return data as T
}
