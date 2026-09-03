import { describe, expect, it } from 'vitest'
import { canAccessRoute, ROUTE_ROLES } from './permissions'

describe('frontend route permissions', () => {
  it('covers every authenticated PRD route group', () => {
    expect(Object.keys(ROUTE_ROLES)).toEqual(expect.arrayContaining([
      '/home',
      '/account',
      '/clients',
      '/products',
      '/kits',
      '/quotes',
      '/expenses',
      '/finance',
      '/cash-book',
      '/dre',
      '/users',
      '/organizations',
      '/settings',
      '/clauses',
    ]))
  })

  it.each([
    ['/clients', 'SALES', true],
    ['/clients', 'FINANCE', false],
    ['/products', 'ADMIN', true],
    ['/products', 'SALES', false],
    ['/kits', 'ADMIN', true],
    ['/kits', 'SUPER_ADMIN', false],
    ['/quotes', 'SALES', true],
    ['/quotes', 'SUPER_ADMIN', false],
    ['/expenses', 'FINANCE', true],
    ['/finance', 'SALES', false],
    ['/users', 'ADMIN', true],
    ['/users', 'SUPER_ADMIN', false],
    ['/organizations', 'SUPER_ADMIN', true],
    ['/organizations', 'ADMIN', false],
    ['/account', 'FINANCE', true],
  ] as const)('returns %s for %s on %s', (route, role, expected) => {
    expect(canAccessRoute(route, role)).toBe(expected)
  })

  it('denies unauthenticated and unknown roles by default', () => {
    expect(canAccessRoute('/clients', null)).toBe(false)
    expect(canAccessRoute('/not-a-route', 'ADMIN')).toBe(false)
  })
})
