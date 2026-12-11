// Client for the CE-2 Express API. In dev, Vite proxies /api to localhost:3000;
// in production Express serves this app and the API from the same origin.

const BASE_URL = import.meta.env.VITE_API_URL || '/api'
const SESSION_KEY = 'traffiq_session'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export const session = {
  token() {
    return localStorage.getItem(SESSION_KEY)
  },
  user() {
    if (!this.token()) return null
    try {
      return JSON.parse(localStorage.getItem(`${SESSION_KEY}_user`))
    } catch {
      return null
    }
  },
  save(token, user) {
    localStorage.setItem(SESSION_KEY, token)
    localStorage.setItem(`${SESSION_KEY}_user`, JSON.stringify(user))
  },
  clear() {
    localStorage.removeItem(SESSION_KEY)
    localStorage.removeItem(`${SESSION_KEY}_user`)
  },
}

export async function request(path, { method = 'GET', body } = {}) {
  const headers = {}
  const token = session.token()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Cannot reach the TraffIQ API. Is the CE-2 server running?', 0)
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    // fall through with null payload
  }
  if (!response.ok) {
    if (response.status === 401 && token) session.clear()
    throw new ApiError(payload?.error || `API request failed (${response.status}).`, response.status)
  }
  if (payload === null) throw new ApiError('The API returned an invalid response.', response.status)
  return payload
}

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  signup: (name, email, password) => request('/auth/signup', { method: 'POST', body: { name, email, password } }),
  me: () => request('/auth/me'),
  loadSignals: () => request('/signals'),
  saveSignals: (signals) => request('/signals', { method: 'PUT', body: { signals } }),
}
