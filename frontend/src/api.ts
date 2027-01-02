import axios from 'axios'

export type Role = 'student' | 'teacher' | 'admin'
export type Session = { accessToken: string; role: Role; mustChangePassword: boolean; firstName?: string; lastName?: string }
type Envelope<T> = { success: true; data: T }
const baseURL = import.meta.env.VITE_MABOX_API_URL?.trim() || '/api/v1'
const http = axios.create({ baseURL, timeout: 15000, withCredentials: true, headers: { Accept: 'application/json' } })
let authTabId: string | null = null
function getAuthTabId() {
  if (authTabId) return authTabId
  try {
    const existing = sessionStorage.getItem('mabox-auth-tab')
    if (existing && /^[a-f\d-]{36}$/i.test(existing)) authTabId = existing
    else {
      authTabId = crypto.randomUUID()
      sessionStorage.setItem('mabox-auth-tab', authTabId)
    }
  } catch { authTabId = crypto.randomUUID() }
  return authTabId
}
export function apiUrl(path: string) {
  const apiBase = new URL(`${baseURL.replace(/\/+$/, '')}/`, window.location.origin)
  return new URL(path, apiBase).toString()
}
let current: Session | null = null
let refreshing: Promise<Session> | null = null
let generation = 0
let ready = false
let restoring: Promise<void> | null = null
const listeners = new Set<() => void>()
export const getSession = () => current
export const isAuthReady = () => ready
export function subscribeSession(callback: () => void) {
  listeners.add(callback)
  return () => { listeners.delete(callback) }
}
export function setSession(next: Session | null) {
  generation++
  current = next
  ready = true
  listeners.forEach(callback => callback())
}
export function restoreSession() {
  if (restoring) return restoring
  restoring = http.post<Envelope<Session>>('/auth/refresh', undefined, { headers: { 'X-Auth-Tab': getAuthTabId() } }).then(result => {
    current = unpack(result.data)
  }).catch(() => {
    current = null
  }).finally(() => {
    ready = true
    generation++
    listeners.forEach(callback => callback())
    restoring = null
  })
  return restoring
}
function unpack<T>(payload: Envelope<T>): T {
  if (!payload || payload.success !== true) throw new Error('The Mabox API is not reachable. Check the configured API URL and try again.')
  return payload.data
}
function message(error: unknown) {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : 'Something went wrong.'
  const serverError = error.response?.data?.error
  const serverMessage = serverError?.message
  if (typeof serverMessage === 'string') {
    const details = serverError.details
    if (Array.isArray(details)) {
      const issues = details.filter((detail: unknown): detail is { field: string; message: string } =>
        typeof detail === 'object' && detail !== null &&
        'field' in detail && typeof detail.field === 'string' &&
        'message' in detail && typeof detail.message === 'string'
      )
      if (issues.length) return `${serverMessage}: ${issues.map(issue => `${issue.field}: ${issue.message}`).join('; ')}`
    }
    return serverMessage
  }
  return error.response ? `The Mabox API returned HTTP ${error.response.status}.` : 'Could not reach the Mabox API. Check your connection and try again.'
}
export async function api<T>(path: string, method = 'GET', data?: unknown, publicRequest = false, binary = false, progress?: (percent: number) => void): Promise<T> {
  const initial = current
  const initialGeneration = generation
  const request = async (token?: string) => {
    const response = await http.request<Envelope<T>>({
      url: path, method, data,
      ...(progress ? { onUploadProgress: (e: { loaded: number; total?: number }) => progress(Math.round(e.loaded * 100 / (e.total || e.loaded || 1))) } : {}),
      ...(path.startsWith('/admin/marketing') ? { timeout: data instanceof FormData ? 300000 : 95000 } : {}),
      ...(binary ? { responseType: 'blob', timeout: 300000 } : {}),
      ...(data instanceof FormData && path.startsWith('/teaching/') ? { timeout: 300000 } : {}),
      ...(path.startsWith('/admin/exam-assistance/') || path.endsWith('/writing-review') ? { timeout: 115000 } : {}),
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(path.startsWith('/auth/') ? { 'X-Auth-Tab': getAuthTabId() } : {}),
      },
    })
    return binary ? response.data as T : unpack(response.data)
  }
  try {
    return await request(publicRequest ? undefined : initial?.accessToken)
  } catch (error) {
    if (!publicRequest && initial && generation === initialGeneration && axios.isAxiosError(error) && error.response?.status === 401) {
      try {
        refreshing ??= http.post<Envelope<Session>>('/auth/refresh', undefined, { headers: { 'X-Auth-Tab': getAuthTabId() } })
          .then(result => {
            const next = unpack(result.data)
            if (generation !== initialGeneration) throw new Error('Your session changed. Please try again.')
            setSession(next)
            return next
          }).catch(err => {
            if (generation === initialGeneration) setSession(null)
            throw err
          }).finally(() => { refreshing = null })
        const next = await refreshing
        return await request(next.accessToken)
      } catch (refreshError) { throw new Error(message(refreshError)) }
    }
    if (binary && axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      try { error.response.data = JSON.parse(await error.response.data.text()) } catch { /* keep status */ }
    }
    throw new Error(message(error))
  }
}

export async function downloadResource(path: string) {
  const { url } = await api<{ url: string }>(path)
  const token = getSession()?.accessToken
  if (!token || !/^private-files\/[A-Za-z0-9_.-]+$/.test(url)) throw new Error('Invalid download link.')
  const response = await http.get<Blob>(url, { responseType: 'blob', timeout: 0, headers: { Authorization: 'Bearer ' + token } })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(response.data)
  const encoded = response.headers['content-disposition']?.match(/filename\*=UTF-8''(.+)/i)?.[1]
  link.download = encoded ? decodeURIComponent(encoded) : 'download'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
