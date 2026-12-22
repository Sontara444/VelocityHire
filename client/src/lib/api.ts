import { clearAuth, getToken, getUser, saveAuth } from '@/lib/auth'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

let refreshPromise: Promise<string | null> | null = null

async function tryRefreshToken(): Promise<string | null> {
  const token = getToken()
  if (!token) return null

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        if (!res.ok) return null
        const data = (await res.json()) as { success?: boolean; token?: string }
        if (!data.token) return null
        const user = getUser()
        if (user) saveAuth(data.token, user)
        return data.token
      } catch {
        return null
      } finally {
        refreshPromise = null
      }
    })()
  }

  return refreshPromise
}

async function handleAuthRetry(
  makeRequest: (token: string | null) => Promise<Response>
): Promise<Response> {
  let res = await makeRequest(getToken())

  if (res.status === 401 && typeof window !== 'undefined') {
    const refreshed = await tryRefreshToken()
    if (refreshed) {
      res = await makeRequest(refreshed)
    }
    if (res.status === 401) {
      clearAuth()
      if (window.location.pathname !== '/login' && window.location.pathname !== '/signup') {
        window.location.replace('/login')
      }
    }
  }

  return res
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await handleAuthRetry((token) =>
    fetch(`${API}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    })
  )

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { message?: string }).message ?? `Request failed ${res.status}`)
  }

  return res.json() as Promise<T>
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const res = await handleAuthRetry((token) =>
    fetch(`${API}${path}`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    })
  )

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { message?: string }).message ?? `Upload failed ${res.status}`)
  }

  return res.json() as Promise<T>
}
