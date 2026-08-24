import { createRouter, createRoute, createRootRoute, Outlet, redirect } from '@tanstack/react-router'
import axios from 'axios'
import { config } from '@/config/env'
import { useAuthStore } from '@/stores/authStore'
import { decodeToken, isTokenExpired } from '@/lib/jwt'
import { AppLayout } from '@/layouts/AppLayout'
import { LoginPage } from '@/features/auth/LoginPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
import { ClientsListPage } from '@/features/clients/ClientsListPage'
import { ClientFormPage } from '@/features/clients/ClientFormPage'
import { ProductsListPage } from '@/features/products/ProductsListPage'
import { ProductFormPage } from '@/features/products/ProductFormPage'
import { KitsListPage } from '@/features/kits/KitsListPage'
import { KitFormPage } from '@/features/kits/KitFormPage'
import { QuotesListPage } from '@/features/quotes/QuotesListPage'
import { QuoteFormPage } from '@/features/quotes/QuoteFormPage'
import { QuoteDetailPage } from '@/features/quotes/QuoteDetailPage'
import { QuoteVersionFormPage } from '@/features/quotes/QuoteVersionFormPage'
import { ExpensesListPage } from '@/features/expenses/ExpensesListPage'
import { ExpenseFormPage } from '@/features/expenses/ExpenseFormPage'
import { FinanceDashboardPage } from '@/features/finance/FinanceDashboardPage'
import { CashBookPage } from '@/features/finance/CashBookPage'
import { DrePage } from '@/features/finance/DrePage'
import { UsersListPage } from '@/features/users/UsersListPage'
import { UserFormPage } from '@/features/users/UserFormPage'
import { OrganizationsPage } from '@/features/organizations/OrganizationsPage'
import { OrganizationSettingsPage } from '@/features/organizations/OrganizationSettingsPage'
import { ClausesManagementPage } from '@/features/clauses/ClausesManagementPage'
import { LandingPage } from '@/pages/LandingPage'
import { SignupPage } from '@/pages/SignupPage'
import { SubscriptionRequiredPage } from '@/pages/SubscriptionRequiredPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { PublicQuotePage } from '@/pages/public/PublicQuotePage'

const rootRoute = createRootRoute({ component: () => <Outlet /> })

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
  validateSearch: (search: Record<string, unknown>): { registered?: boolean } => ({
    registered: search.registered === 'true' ? true : undefined,
  }),
})

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
})

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
})

const publicQuoteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/quotes/$token',
  component: PublicQuotePage,
})

const accountRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/account',
  component: ChangePasswordPage,
})

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
})

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  component: SignupPage,
  validateSearch: (search: Record<string, unknown>) => ({
    canceled: search.canceled === 'true',
  }),
})

const subscriptionRequiredRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/subscription-required',
  component: SubscriptionRequiredPage,
  beforeLoad: () => {
    const { accessToken } = useAuthStore.getState()
    if (!accessToken) throw redirect({ to: '/login' })
  },
})

const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_authenticated',
  component: AppLayout,
  beforeLoad: async () => {
    const { accessToken } = useAuthStore.getState()
    if (accessToken && !isTokenExpired(accessToken)) return
    try {
      const { data } = await axios.post<{ accessToken: string }>(
        `${config.apiBaseUrl}/auth/refresh`,
        {},
        { withCredentials: true },
      )
      useAuthStore.getState().setAuth(data.accessToken, decodeToken(data.accessToken))
    } catch {
      useAuthStore.getState().clearAuth()
      throw redirect({ to: '/login' })
    }
  },
})

const homeRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/home',
  component: DashboardPage,
})

const clientsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients',
  component: ClientsListPage,
})

const clientCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients/new',
  component: ClientFormPage,
})

const clientEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients/$id/edit',
  component: ClientFormPage,
})

const productsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products',
  component: ProductsListPage,
})

const productCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products/new',
  component: ProductFormPage,
})

const productEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products/$id/edit',
  component: ProductFormPage,
})

const kitsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits',
  component: KitsListPage,
})

const kitCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits/new',
  component: KitFormPage,
})

const kitEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits/$id/edit',
  component: KitFormPage,
})

const quotesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes',
  component: QuotesListPage,
})

const quoteCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/new',
  component: QuoteFormPage,
})

const quoteDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/$id',
  component: QuoteDetailPage,
})

const quoteAddVersionRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/$id/versions/new',
  component: QuoteVersionFormPage,
})

const expensesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses',
  component: ExpensesListPage,
})

const expenseCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/new',
  component: ExpenseFormPage,
})

const expenseEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/$id/edit',
  component: ExpenseFormPage,
})

const financeDashboardRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/finance',
  component: FinanceDashboardPage,
})

const cashBookRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/cash-book',
  component: CashBookPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN' && user?.role !== 'FINANCE') {
      throw redirect({ to: '/home' })
    }
  },
})

const dreRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/dre',
  component: DrePage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN' && user?.role !== 'FINANCE') {
      throw redirect({ to: '/home' })
    }
  },
})

const usersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/users',
  component: UsersListPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN') throw redirect({ to: '/home' })
  },
})

const userCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/users/new',
  component: UserFormPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN') throw redirect({ to: '/home' })
  },
})

const organizationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/organizations',
  component: OrganizationsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'SUPER_ADMIN') throw redirect({ to: '/home' })
  },
})

const settingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
  component: OrganizationSettingsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN') throw redirect({ to: '/home' })
  },
})

const clausesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clauses',
  component: ClausesManagementPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN') throw redirect({ to: '/home' })
  },
})

const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  landingRoute,
  signupRoute,
  subscriptionRequiredRoute,
  publicQuoteRoute,
  authenticatedRoute.addChildren([
    homeRoute,
    clientsRoute,
    clientCreateRoute,
    clientEditRoute,
    productsRoute,
    productCreateRoute,
    productEditRoute,
    kitsRoute,
    kitCreateRoute,
    kitEditRoute,
    quotesRoute,
    quoteCreateRoute,
    quoteDetailRoute,
    quoteAddVersionRoute,
    expensesRoute,
    expenseCreateRoute,
    expenseEditRoute,
    financeDashboardRoute,
    cashBookRoute,
    dreRoute,
    usersRoute,
    userCreateRoute,
    organizationsRoute,
    settingsRoute,
    clausesRoute,
    accountRoute,
  ]),
])

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
