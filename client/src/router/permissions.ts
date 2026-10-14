import type { AuthUser } from '@/lib/jwt'

export type AppRole = AuthUser['role']

const ALL_ROLES: readonly AppRole[] = ['SUPER_ADMIN', 'ADMIN', 'SALES', 'FINANCE']

/** Role matrix for authenticated route groups. API authorization remains authoritative. */
export const ROUTE_ROLES: Record<string, readonly AppRole[]> = {
  '/home': ALL_ROLES,
  '/account': ALL_ROLES,
  '/clients': ['ADMIN', 'SALES'],
  '/products': ['ADMIN'],
  '/kits': ['ADMIN'],
  '/quotes': ['ADMIN', 'SALES'],
  '/pending': ['ADMIN', 'SALES', 'FINANCE'],
  '/pending/whatsapp': ['ADMIN'],
  '/works': ['ADMIN', 'SALES', 'FINANCE'],
  '/works/templates': ['ADMIN'],
  '/expenses': ['ADMIN', 'FINANCE'],
  '/finance': ['ADMIN', 'FINANCE'],
  '/cash-book': ['ADMIN', 'FINANCE'],
  '/dre': ['ADMIN', 'FINANCE'],
  '/users': ['ADMIN'],
  '/organizations': ['SUPER_ADMIN'],
  '/settings': ['ADMIN'],
  '/clauses': ['ADMIN'],
}

export function canAccessRoute(
  route: string,
  role: AppRole | null | undefined,
): boolean {
  if (!role) return false
  return ROUTE_ROLES[route]?.includes(role) ?? false
}
