export interface AuthUser {
  userId: string
  role: 'SUPER_ADMIN' | 'ADMIN' | 'SALES' | 'FINANCE'
  organizationId: string | null
  subscriptionStatus: string | null
}

export function isTokenExpired(token: string): boolean {
  try {
    const base64url = token.split('.')[1]
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as { exp?: number }
    if (!payload.exp) return false
    return Date.now() >= payload.exp * 1000
  } catch {
    return true
  }
}

export function decodeToken(token: string): AuthUser {
  try {
    const base64url = token.split('.')[1]
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as {
      userId: string
      role: string
      organizationId?: string | null
      subscriptionStatus?: string | null
    }
    if (!payload.userId || !payload.role) {
      throw new Error('Token payload missing required fields')
    }
    return {
      userId: payload.userId,
      role: payload.role as AuthUser['role'],
      organizationId: payload.organizationId ?? null,
      subscriptionStatus: payload.subscriptionStatus ?? null,
    }
  } catch {
    throw new Error('Invalid token')
  }
}
