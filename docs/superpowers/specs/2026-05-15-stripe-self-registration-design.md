# Stripe + Self-Registration Implementation Design

## Goal

Allow users to self-register (creating their own organization and admin account) and pay via Stripe subscription with a 7-day trial, credit card required at signup.

## Architecture

Public `/signup` page collects company name, email, and password. The backend creates the Organization + User + Stripe Customer atomically, then returns a Stripe Checkout Session URL. The browser redirects to Stripe's hosted checkout where the user enters their card. Stripe handles the trial natively (`trial_period_days: 7`). A webhook endpoint receives Stripe events and keeps the organization's subscription status in sync. All authenticated API routes check subscription status from the JWT; if not `trialing` or `active`, they return 402 and the frontend redirects to a subscription wall.

## Tech Stack

- **Stripe SDK**: `stripe` (Node.js) on server, no Stripe.js on client (Stripe Checkout is hosted)
- **Prisma**: schema migration for three new fields on Organization
- **Express**: new `/auth/signup`, `/billing/webhook`, `/billing/portal` endpoints
- **TanStack Router**: new `/signup` and `/subscription-required` routes
- **React Query**: new hooks for signup and billing portal

---

## Schema Changes

Three new fields on `Organization`:

```prisma
model Organization {
  // ... existing fields ...
  stripeCustomerId     String?  @unique
  stripeSubscriptionId String?  @unique
  subscriptionStatus   String?  // 'trialing' | 'active' | 'past_due' | 'canceled'
}
```

No new models required.

---

## Backend

### New endpoints

#### `POST /auth/signup` — public, no authentication

**Request body:**
```json
{ "companyName": "string", "email": "string", "password": "string" }
```

**Logic (atomic):**
1. Validate input (companyName min 2, email valid, password min 8)
2. Check email not already in use
3. Create `Organization` (`name: companyName`)
4. Create `User` (`email`, `passwordHash`, `role: ADMIN`, `organizationId`, `isActive: true`)
5. Create Stripe Customer (`email`, `metadata: { organizationId }`)
6. Save `stripeCustomerId` on Organization
7. Create Stripe Checkout Session:
   - `mode: 'subscription'`
   - `trial_period_days: 7`
   - `line_items`: Cantrus monthly plan price ID (from env `STRIPE_PRICE_ID`)
   - `customer`: stripeCustomerId
   - `success_url`: `${FRONTEND_URL}/login?registered=true`
   - `cancel_url`: `${FRONTEND_URL}/signup?canceled=true`
8. Return `{ checkoutUrl: session.url }`

**Error responses:**
- 400 `VALIDATION_ERROR` — invalid input
- 400 `EMAIL_TAKEN` — email already registered
- 500 — Stripe API failure (rollback: delete created user + org)

#### `POST /billing/webhook` — public, verified via Stripe signature

**Headers:** `stripe-signature` (verified with `STRIPE_WEBHOOK_SECRET`)

**Events handled:**
- `checkout.session.completed` → update org: `stripeSubscriptionId`, `subscriptionStatus: 'trialing'`
- `customer.subscription.updated` → update org: `subscriptionStatus` (mirror `subscription.status`)
- `customer.subscription.deleted` → update org: `subscriptionStatus: 'canceled'`

Lookup org by `stripeCustomerId` (from event's `customer` field).

**Note:** Use `express.raw()` middleware on this route only — Stripe signature verification requires the raw body.

#### `POST /billing/portal` — authenticated (any role)

Creates a Stripe Customer Portal Session for the authenticated user's organization. Returns `{ portalUrl }`. Frontend redirects the browser to that URL.

### JWT changes

Add `subscriptionStatus` to the JWT payload alongside `userId`, `role`, `organizationId`. Updated on every token refresh from the database.

### Middleware: `requireActiveSubscription`

Applied to all authenticated routes (after `authenticate`). Reads `subscriptionStatus` from `req.user`. If not `trialing` or `active`, returns:
```json
{ "error": "Subscription required", "code": "SUBSCRIPTION_REQUIRED" }
```
with HTTP 402.

**Exception:** `/billing/portal` and `/auth/logout` must bypass this middleware so users can manage/pay even when blocked.

---

## Frontend

### New pages

#### `/signup` — public route

Form fields: Company name, email, password, confirm password.

On submit:
1. Call `POST /auth/signup`
2. On success: `window.location.href = checkoutUrl` (full redirect to Stripe)
3. On `EMAIL_TAKEN`: show inline error
4. On network error: show generic error

Link to `/login` for users who already have an account.

#### `/subscription-required` — public route

Shown when any API call returns 402. Displays:
- "Seu período de teste encerrou ou houve um problema com o pagamento."
- Button: "Gerenciar assinatura" → calls `POST /billing/portal`, redirects to portal URL
- Button: "Sair" → logout

#### `/login` (existing — minor change)

When `?registered=true` query param is present, show success banner: "Cadastro realizado com sucesso! Faça login para começar."

#### `/signup` (continued — cancel handling)

When `?canceled=true` query param is present (user abandoned Stripe Checkout), show info banner: "Cadastro não finalizado. Clique em Criar conta para tentar novamente." The form stays pre-filled with their email if available.

### Settings page (existing — addition)

Add "Assinatura" section with:
- Current status (trialing / active / past_due / canceled)
- Button "Gerenciar assinatura" → calls billing portal endpoint

### Landing page (existing — change CTAs)

- Primary CTA (hero + final CTA section): change from WhatsApp link to `/signup`
- Add WhatsApp as secondary ghost button: "Falar com a gente"

### Axios 402 interceptor

In the existing Axios instance, add a response interceptor: on 402 with code `SUBSCRIPTION_REQUIRED`, redirect to `/subscription-required`.

---

## Environment Variables

**Server:**
```
STRIPE_SECRET_KEY=sk_live_...
STRIPE_PRICE_ID=price_...       # Monthly subscription price ID from Stripe dashboard
STRIPE_WEBHOOK_SECRET=whsec_... # From Stripe webhook endpoint configuration
FRONTEND_URL=https://constru-manager-theta.vercel.app
```

**Client:**
No Stripe publishable key needed — Stripe Checkout is fully server-side hosted.

---

## Access Control Flow

```
User logs in → JWT includes subscriptionStatus
     ↓
Every API request → requireActiveSubscription middleware
     ↓
status = 'trialing' or 'active' → allow
status = 'past_due' or 'canceled' or null → 402
     ↓
Frontend Axios interceptor catches 402 → redirect /subscription-required
     ↓
User clicks "Gerenciar assinatura" → POST /billing/portal → redirect to Stripe Portal
     ↓
User updates payment → Stripe fires customer.subscription.updated
     ↓
Webhook updates org.subscriptionStatus = 'active'
     ↓
User logs in again → JWT updated → access restored
```

**Latency note:** JWT access tokens live up to 15 minutes. After a subscription status change, the user may need to re-login or wait for token refresh before the new status takes effect. This is acceptable.

**Webhook race condition:** Stripe fires `checkout.session.completed` within seconds of checkout completion. On the rare occasion a user logs in before the webhook arrives (subscriptionStatus still `null`), they will receive a 402 and see the subscription wall. Refreshing the login after a few seconds resolves it. No special handling required — the window is too small to warrant complexity.

---

## What Is NOT in Scope

- Email notifications (trial ending reminders, payment failure notices)
- Proration or plan changes
- Annual billing option
- Coupon/discount codes
- Webhook retry handling beyond idempotency (Stripe retries automatically)
