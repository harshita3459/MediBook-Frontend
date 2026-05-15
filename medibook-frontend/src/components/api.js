const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const AUTH_BASE_URL = (import.meta.env.VITE_AUTH_BASE_URL || '').replace(/\/$/, '')

function resolveUrl(path, baseUrl = API_BASE_URL) {
  if (!path.startsWith('/')) return `${baseUrl}/${path}`
  return `${baseUrl}${path}`
}

async function parseJsonSafe(response) {
  const text = await response.text()
  if (!text) return null

  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

function toErrorMessage(error, fallback) {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

async function fetchJson(path, options = {}, fallbackMessage = 'Request failed') {
  try {
    const response = await fetch(resolveUrl(path), options)
    const body = await parseJsonSafe(response)

    if (!response.ok) {
      throw new Error(body?.message || `${fallbackMessage} (${response.status})`)
    }

    return body
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Cannot connect to the MediBook backend. Please start the API gateway on port 8080.')
    }
    throw error
  }
}

export const tokenStorage = {
  getAccess: () => localStorage.getItem('medibook_access_token'),
  getRefresh: () => localStorage.getItem('medibook_refresh_token'),
  getUser: () => JSON.parse(localStorage.getItem('medibook_user') || 'null'),
  set: (access, refresh, user) => {
    localStorage.setItem('medibook_access_token', access)
    if (refresh) localStorage.setItem('medibook_refresh_token', refresh)
    if (user) localStorage.setItem('medibook_user', JSON.stringify(user))
  },
  clear: () => {
    localStorage.removeItem('medibook_access_token')
    localStorage.removeItem('medibook_refresh_token')
    localStorage.removeItem('medibook_user')
  },
}

async function request(path, options = {}, isRetry = false) {
  const token = tokenStorage.getAccess()
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }

  let response
  try {
    response = await fetch(resolveUrl(path), { ...options, headers })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Cannot connect to the MediBook backend. Please start the API gateway on port 8080.')
    }
    throw error
  }

  if (response.status === 401 && !isRetry) {
    const refreshed = await authApi.refresh()
    if (refreshed) return request(path, options, true)
    tokenStorage.clear()
    window.location.assign('/login')
    return null
  }

  if (!response.ok) {
    const body = await parseJsonSafe(response)
    throw new Error(body?.message || `Request failed (${response.status})`)
  }

  if (response.status === 204) return null
  return parseJsonSafe(response)
}

export const authApi = {
  login: async (email, password) => {
    const data = await fetchJson('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }, 'Login failed')

    const user = {
      userId: data.userId,
      fullName: data.fullName,
      email: data.email,
      role: data.role,
      profilePicUrl: data.profilePicUrl || null,
    }

    tokenStorage.set(data.accessToken, data.refreshToken, user)
    return { ...data, user }
  },

  register: async (fullName, email, password, phone = null, role = 'PATIENT') => {
    await fetchJson('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, password, phone, role }),
    }, 'Registration failed')

    return authApi.login(email, password)
  },

  refresh: async () => {
    try {
      const refreshToken = tokenStorage.getRefresh()
      if (!refreshToken) return false

      const data = await fetchJson('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }, 'Token refresh failed')

      if (data?.accessToken) {
        const user = tokenStorage.getUser()
        tokenStorage.set(data.accessToken, data.refreshToken || refreshToken, user)
        return true
      }

      return false
    } catch {
      return false
    }
  },

  logout: async () => {
    try {
      await request('/api/v1/auth/logout', { method: 'POST' })
    } catch { }
    tokenStorage.clear()
  },

  getProfile: (userId) => request(`/api/v1/auth/profile/${userId}`),
  updateProfile: (userId, body) => request(`/api/v1/auth/profile/${userId}`, { method: 'PUT', body: JSON.stringify(body) }),
  googleLoginUrl: () => AUTH_BASE_URL ? `${AUTH_BASE_URL}/oauth2/authorization/google` : `/oauth2/authorization/google`,
}

export const providerApi = {
  list: () => request('/api/v1/providers'),
  search: (keyword = '') => request(`/api/v1/providers/search?${new URLSearchParams({ keyword })}`),
  get: (id) => request(`/api/v1/providers/${id}`),
  byUserId: (userId) => request(`/api/v1/providers/user/${userId}`),
  bySpecialization: (spec) => request(`/api/v1/providers/specialization/${encodeURIComponent(spec)}`),
  byCity: (city) => request(`/api/v1/providers/city/${encodeURIComponent(city)}`),
  topRated: (minRating = 4.0) => request(`/api/v1/providers/top-rated?minRating=${minRating}`),
  pending: () => request('/api/v1/providers/admin/pending'),
  all: () => request('/api/v1/providers/admin/all'),
  register: (body) => request('/api/v1/providers/register', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/api/v1/providers/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  verify: (id) => request(`/api/v1/providers/${id}/verify`, { method: 'PUT' }),
  reject: (id) => request(`/api/v1/providers/${id}/reject`, { method: 'PUT' }),
  setAvailability: (id, available) => request(`/api/v1/providers/${id}/availability?available=${available}`, { method: 'PUT' }),
  delete: (id) => request(`/api/v1/providers/${id}`, { method: 'DELETE' }),
}

export function asArray(data) {
  return Array.isArray(data) ? data : data?.content ?? []
}

export function normalizeProvider(provider) {
  if (!provider) return null
  return {
    ...provider,
    isVerified: provider.isVerified !== undefined ? provider.isVerified : (provider.verified ?? false),
    isAvailable: provider.isAvailable !== undefined ? provider.isAvailable : (provider.available ?? false),
  }
}

export function normalizeSlot(slot) {
  if (!slot) return null
  return {
    ...slot,
    // Jackson strips "is" prefix from primitive booleans, so handle both forms
    isBooked: slot.isBooked ?? slot.booked ?? false,
    isBlocked: slot.isBlocked ?? slot.blocked ?? false,
    // Normalize LocalDate/LocalTime that may come as arrays from backend
    slotDate: normalizeDate(slot.slotDate || slot.date),
    date: normalizeDate(slot.slotDate || slot.date),
    startTime: normalizeTime(slot.startTime),
    endTime: normalizeTime(slot.endTime),
  }
}

/**
 * Normalize appointment fields that may come as LocalDate/LocalTime arrays
 * if backend Jackson is not configured with write-dates-as-timestamps=false.
 * Array format: [2026,4,26] for date, [22,4] for time.
 */
export function normalizeAppointment(a) {
  if (!a) return null
  return {
    ...a,
    appointmentDate: normalizeDate(a.appointmentDate),
    startTime: normalizeTime(a.startTime),
    endTime: normalizeTime(a.endTime),
  }
}

function normalizeDate(val) {
  if (!val) return null
  if (typeof val === 'string') return val.split('T')[0]           // already "2026-04-26"
  if (Array.isArray(val)) {                                        // [2026, 4, 26]
    const [y, m, d] = val
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  return String(val)
}

function normalizeTime(val) {
  if (!val) return null
  if (typeof val === 'string') return val.slice(0, 5)             // "22:04:00" → "22:04"
  if (Array.isArray(val)) {                                        // [22, 4] or [22, 4, 0]
    const [h, m] = val
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  return String(val)
}

export function isRole(profile, role) {
  return String(profile?.role || '').toUpperCase() === role
}

export const scheduleApi = {
  available: (providerId, date = null) => {
    const params = new URLSearchParams({ providerId })
    if (date) params.set('date', date)
    return request(`/api/v1/slots/available?${params}`)
  },
  get: (id) => request(`/api/v1/slots/${id}`),
  add: (body) => request('/api/v1/slots/add', { method: 'POST', body: JSON.stringify(body) }),
  addRecurring: (body) => request('/api/v1/slots/recurring', { method: 'POST', body: JSON.stringify(body) }),
  byProvider: (providerId) => request(`/api/v1/slots/provider/${providerId}`),
  block: (id) => request(`/api/v1/slots/${id}/block`, { method: 'PUT' }),
  unblock: (id) => request(`/api/v1/slots/${id}/unblock`, { method: 'PUT' }),
  update: (id, body) => request(`/api/v1/slots/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => request(`/api/v1/slots/${id}`, { method: 'DELETE' }),
}

export const appointmentApi = {
  book: (body) => request('/api/v1/appointments', { method: 'POST', body: JSON.stringify(body) }),
  get: (id) => request(`/api/v1/appointments/${id}`),
  byPatient: (patientId) => request(`/api/v1/appointments/patient/${patientId}`),
  upcoming: (patientId) => request(`/api/v1/appointments/patient/${patientId}/upcoming`),
  byProvider: (providerId) => request(`/api/v1/appointments/provider/${providerId}`),
  byProviderAndDate: (providerId, date) => request(`/api/v1/appointments/provider/${providerId}/date?date=${date}`),
  all: () => request('/api/v1/appointments'),
  count: (providerId) => request(`/api/v1/appointments/provider/${providerId}/count`),
  cancel: (id, reason) => request(`/api/v1/appointments/${id}/cancel`, { method: 'PUT', body: JSON.stringify({ reason }) }),
  reschedule: (id, newSlotId) => request(`/api/v1/appointments/${id}/reschedule`, { method: 'PUT', body: JSON.stringify({ newSlotId }) }),
  complete: (id) => request(`/api/v1/appointments/${id}/complete`, { method: 'PUT' }),
}

const normalizePaymentMode = (value) => {
  const normalized = String(value || '').trim().toUpperCase()
  if (['CARD', 'UPI', 'CASH', 'NET_BANKING', 'WALLET'].includes(normalized)) return normalized
  if (['PAYPAL', 'ONLINE', 'NETBANKING'].includes(normalized)) return 'NET_BANKING'
  return 'CARD'
}

export const paymentApi = {
  create: (body) => {
    const mode = normalizePaymentMode(body?.mode ?? body?.paymentMethod ?? body?.modeOfPayment)
    const payload = { ...body, mode, paymentMethod: mode, modeOfPayment: mode }
    return request('/api/v1/payments', { method: 'POST', body: JSON.stringify(payload) })
  },
  get: (id) => request(`/api/v1/payments/${id}`),
  byAppointment: (appointmentId) => request(`/api/v1/payments/appointment/${appointmentId}`),
  byPatient: (patientId) => request(`/api/v1/payments/patient/${patientId}`),
  history: (patientId) => request(`/api/v1/payments/patient/${patientId}/history`),
  invoice: (id) => request(`/api/v1/payments/${id}/invoice`),
  refund: (id, reason) => request(`/api/v1/payments/${id}/refund`, { method: 'POST', body: JSON.stringify({ reason }) }),
  earnings: (providerId) => request(`/api/v1/payments/provider/${providerId}/earnings`),
  revenue: (providerId) => request(`/api/v1/payments/provider/${providerId}/revenue`),
}

export const reviewApi = {
  byProvider: (providerId) => request(`/api/v1/reviews/provider/${providerId}`),
  byPatient: (patientId) => request(`/api/v1/reviews/patient/${patientId}`),
  byAppointment: (appointmentId) => request(`/api/v1/reviews/appointment/${appointmentId}`),
  avgRating: (providerId) => request(`/api/v1/reviews/provider/${providerId}/avg-rating`),
  count: (providerId) => request(`/api/v1/reviews/provider/${providerId}/count`),
  add: (body) => request('/api/v1/reviews', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/api/v1/reviews/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => request(`/api/v1/reviews/${id}`, { method: 'DELETE' }),
}

export const recordApi = {
  byPatient: (patientId) => request(`/api/v1/records/patient/${patientId}`),
  byProvider: (providerId) => request(`/api/v1/records/provider/${providerId}`),
  byAppointment: (appointmentId) => request(`/api/v1/records/appointment/${appointmentId}`),
  get: (id) => request(`/api/v1/records/${id}`),
  count: (patientId) => request(`/api/v1/records/patient/${patientId}/count`),
  create: (body) => request('/api/v1/records', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/api/v1/records/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  attach: (id, attachmentUrl) => request(`/api/v1/records/${id}/attach`, { method: 'PUT', body: JSON.stringify({ attachmentUrl }) }),
  providerFollowUps: (providerId) => request(`/api/v1/records/provider/${providerId}/followups`),
  delete: (id) => request(`/api/v1/records/${id}`, { method: 'DELETE' }),
}

export const notificationApi = {
  list: (recipientId) => request(`/api/v1/notifications/recipient/${recipientId}`),
  unread: (recipientId) => request(`/api/v1/notifications/recipient/${recipientId}/unread`),
  unreadCount: (recipientId) => request(`/api/v1/notifications/recipient/${recipientId}/count`),
  markRead: (id) => request(`/api/v1/notifications/${id}/read`, { method: 'PUT' }),
  markAllRead: (recipientId) => request(`/api/v1/notifications/recipient/${recipientId}/read-all`, { method: 'PUT' }),
  delete: (id) => request(`/api/v1/notifications/${id}`, { method: 'DELETE' }),
}

export function getFriendlyErrorMessage(error, fallbackMessage) {
  return toErrorMessage(error, fallbackMessage)
}
