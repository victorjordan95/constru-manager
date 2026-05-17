# Organization Logo Upload — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow ADMIN users to upload a logo for their organization; display it in the sidebar and in PDF quote headers.

**Architecture:** Backend adds `logoUrl` to `Organization`, exposes `GET /organizations/current` and `POST /organizations/:id/logo` (uploads buffer to Cloudinary via SDK, saves URL). Frontend fetches org logo on load, shows it in the sidebar; `generateQuotePDF` accepts the URL and renders it in the header.

**Tech Stack:** Express, Prisma, PostgreSQL, multer (multipart parsing), cloudinary SDK, React, TanStack Query, jsPDF

---

## File Map

| File | Action |
|------|--------|
| `server/src/prisma/schema.prisma` | Add `logoUrl String?` to `Organization` |
| `server/src/config/env.schema.ts` | Add 3 Cloudinary env vars |
| `server/src/lib/cloudinary.ts` | Create — configure SDK + export `uploadImageBuffer` |
| `server/src/features/organizations/organizations.service.ts` | Add `getCurrentOrg`, `updateOrgLogoUrl` |
| `server/src/features/organizations/organizations.controller.ts` | Add `handleGetCurrentOrg`, `handleUploadLogo` |
| `server/src/features/organizations/organizations.routes.ts` | Add new routes before SUPER_ADMIN middleware |
| `server/src/features/organizations/organizations.routes.test.ts` | Create — integration tests for new routes |
| `client/src/features/organizations/types.ts` | Add `logoUrl` to `Organization` |
| `client/src/features/organizations/api.ts` | Add `getCurrentOrganization`, `uploadOrgLogo` |
| `client/src/features/organizations/hooks.ts` | Add `useCurrentOrganization`, `useUploadOrgLogo` |
| `client/src/features/organizations/OrganizationSettingsPage.tsx` | Create — logo preview + upload form |
| `client/src/layouts/AppLayout.tsx` | Fetch org logo, show img or text fallback |
| `client/src/router/index.tsx` | Add `/settings` route (ADMIN only) |
| `client/src/features/quotes/QuotePDF.ts` | Accept `logoUrl?`, render image in header |
| `client/src/features/quotes/QuoteDetailPage.tsx` | Pass org `logoUrl` to `generateQuotePDF` |

---

## Task 1: Add `logoUrl` to schema and run migration

**Files:**
- Modify: `server/src/prisma/schema.prisma`

- [ ] **Step 1: Add `logoUrl` field to `Organization` model**

In `schema.prisma`, add the field after `isActive`:

```prisma
model Organization {
  id              String           @id @default(cuid())
  name            String
  isActive        Boolean          @default(true)
  logoUrl         String?
  createdAt       DateTime         @default(now())
  users           User[]
  clients         Client[]
  products        Product[]
  kits            Kit[]
  quotes          Quote[]
  fixedExpenses   FixedExpense[]
  financeSettings FinanceSettings?
}
```

- [ ] **Step 2: Run migration**

```bash
cd server && npx prisma migrate dev --name add-org-logo-url
```

Expected: `Your database is now in sync with your schema.`

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: no errors

---

## Task 2: Add Cloudinary env vars + `lib/cloudinary.ts`

**Files:**
- Modify: `server/src/config/env.schema.ts`
- Create: `server/src/lib/cloudinary.ts`

- [ ] **Step 1: Install dependencies**

```bash
cd server && npm install multer cloudinary && npm install -D @types/multer
```

Expected: packages added to `package.json`

- [ ] **Step 2: Add Cloudinary vars to env schema**

Replace the contents of `server/src/config/env.schema.ts`:

```ts
import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid URL'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string(),
  JWT_REFRESH_EXPIRES_IN: z.string(),
  CORS_ORIGIN: z.string().url('CORS_ORIGIN must be a valid URL'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;
```

- [ ] **Step 3: Add the 3 vars to your local `.env` file (manual step)**

```
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Get these from https://console.cloudinary.com → Dashboard. Also add them to Railway environment variables.

- [ ] **Step 4: Create `server/src/lib/cloudinary.ts`**

```ts
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
});

export async function uploadImageBuffer(buffer: Buffer, folder: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, transformation: [{ width: 400, crop: 'limit' }] },
      (error, result) => {
        if (error || !result) reject(error ?? new Error('Upload failed'));
        else resolve(result.secure_url);
      },
    );
    stream.end(buffer);
  });
}
```

- [ ] **Step 5: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: no errors

---

## Task 3: Backend service + controller + routes for `GET /organizations/current` and `POST /:id/logo`

**Files:**
- Modify: `server/src/features/organizations/organizations.service.ts`
- Modify: `server/src/features/organizations/organizations.controller.ts`
- Modify: `server/src/features/organizations/organizations.routes.ts`

- [ ] **Step 1: Add `getCurrentOrg` and `updateOrgLogoUrl` to the service**

Append to `server/src/features/organizations/organizations.service.ts`:

```ts
export async function getCurrentOrg(organizationId: string) {
  return prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, logoUrl: true },
  });
}

export async function updateOrgLogoUrl(id: string, logoUrl: string) {
  return prisma.organization.update({ where: { id }, data: { logoUrl } });
}
```

- [ ] **Step 2: Add the two new handlers to the controller**

In `server/src/features/organizations/organizations.controller.ts`, add these imports at the top:

```ts
import multer from 'multer';
import { uploadImageBuffer } from '../../lib/cloudinary';
import { getCurrentOrg, updateOrgLogoUrl } from './organizations.service';
```

Also update the import from `./organizations.service` to include the new functions (merge with existing import):

```ts
import {
  listOrganizations,
  createOrganization,
  updateOrganization,
  createAdminForOrg,
  getCurrentOrg,
  updateOrgLogoUrl,
} from './organizations.service';
```

Add multer instance (in-memory, 2 MB limit, images only) after the imports:

```ts
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('FILE_TYPE_INVALID'));
  },
});
```

Add the two new handlers at the end of the controller file:

```ts
export async function handleGetCurrentOrg(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    if (!organizationId) {
      res.status(400).json({ error: 'No organization', code: 'NO_ORGANIZATION' });
      return;
    }
    const org = await getCurrentOrg(organizationId);
    if (!org) {
      res.status(404).json({ error: 'Organization not found', code: 'NOT_FOUND' });
      return;
    }
    res.json(org);
  } catch (err) {
    next(err);
  }
}

export async function handleUploadLogo(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, role } = (req as AuthenticatedRequest).user;
    const targetId = req.params.id as string;

    if (role === 'ADMIN' && organizationId !== targetId) {
      res.status(403).json({ error: 'FORBIDDEN', code: 'FORBIDDEN' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'FILE_REQUIRED', code: 'FILE_REQUIRED' });
      return;
    }

    const logoUrl = await uploadImageBuffer(req.file.buffer, 'org-logos');
    const org = await updateOrgLogoUrl(targetId, logoUrl);
    if (!org) {
      res.status(404).json({ error: 'Organization not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ logoUrl });
  } catch (err) {
    next(err);
  }
}
```

Also add the missing import for `AuthenticatedRequest` at the top of the controller:

```ts
import { AuthenticatedRequest } from '../auth/auth.types';
```

- [ ] **Step 3: Register the new routes (before the SUPER_ADMIN middleware)**

Replace the entire `server/src/features/organizations/organizations.routes.ts` with:

```ts
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import {
  handleListOrgs,
  handleCreateOrg,
  handleUpdateOrg,
  handleCreateAdmin,
  handleGetCurrentOrg,
  handleUploadLogo,
  upload,
} from './organizations.controller';

export const organizationsRouter = Router();

// Routes accessible without SUPER_ADMIN (must come before the use() call below)
organizationsRouter.get('/current', authenticate, handleGetCurrentOrg);
organizationsRouter.post(
  '/:id/logo',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  upload.single('logo'),
  handleUploadLogo,
);

// SUPER_ADMIN-only routes
organizationsRouter.use(authenticate, authorize('SUPER_ADMIN'));
organizationsRouter.get('/', handleListOrgs);
organizationsRouter.post('/', handleCreateOrg);
organizationsRouter.patch('/:id', handleUpdateOrg);
organizationsRouter.post('/:orgId/admin', handleCreateAdmin);
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: no errors

---

## Task 4: Integration tests for new org routes

**Files:**
- Create: `server/src/features/organizations/organizations.routes.test.ts`

- [ ] **Step 1: Create the test file**

```ts
import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword, signAccessToken } from '../auth/auth.service';

// Mock Cloudinary so tests don't require real credentials
jest.mock('../../lib/cloudinary', () => ({
  uploadImageBuffer: jest.fn().mockResolvedValue('https://res.cloudinary.com/test/image/upload/logo.jpg'),
}));

const UNIQUE = `p4-orgs-${Date.now()}`;

let adminToken: string;
let salesToken: string;
let superAdminToken: string;
let testOrgId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } });
  testOrgId = org.id;

  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: `${UNIQUE}-admin@test.com`, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: `${UNIQUE}-sales@test.com`, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
      { email: `${UNIQUE}-super@test.com`, passwordHash: pw, role: 'SUPER_ADMIN', organizationId: null },
    ],
  });

  const users = await prisma.user.findMany({
    where: { email: { startsWith: UNIQUE } },
    select: { id: true, email: true, role: true },
  });
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));

  adminToken = signAccessToken({ userId: byEmail[`${UNIQUE}-admin@test.com`].id, role: 'ADMIN', organizationId: testOrgId });
  salesToken = signAccessToken({ userId: byEmail[`${UNIQUE}-sales@test.com`].id, role: 'SALES', organizationId: testOrgId });
  superAdminToken = signAccessToken({ userId: byEmail[`${UNIQUE}-super@test.com`].id, role: 'SUPER_ADMIN', organizationId: null });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } });
  await prisma.$disconnect();
});

// ─── GET /organizations/current ───────────────────────────────────────────────

describe('GET /organizations/current', () => {
  it('returns org id, name, logoUrl for ADMIN', async () => {
    const res = await request(app)
      .get('/organizations/current')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(testOrgId);
    expect(res.body.name).toBeDefined();
    expect('logoUrl' in res.body).toBe(true);
  });

  it('returns org for SALES', async () => {
    const res = await request(app)
      .get('/organizations/current')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(testOrgId);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get('/organizations/current');
    expect(res.status).toBe(401);
  });
});

// ─── POST /organizations/:id/logo ─────────────────────────────────────────────

describe('POST /organizations/:id/logo', () => {
  it('returns 400 FILE_REQUIRED when no file sent', async () => {
    const res = await request(app)
      .post(`/organizations/${testOrgId}/logo`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('FILE_REQUIRED');
  });

  it('returns 403 FORBIDDEN when ADMIN tries to upload to a different org', async () => {
    const otherOrg = await prisma.organization.create({ data: { name: `Other ${UNIQUE}` } });
    const res = await request(app)
      .post(`/organizations/${otherOrg.id}/logo`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('logo', Buffer.from('fake-image'), { filename: 'logo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await prisma.organization.delete({ where: { id: otherOrg.id } });
  });

  it('returns 403 for SALES role', async () => {
    const res = await request(app)
      .post(`/organizations/${testOrgId}/logo`)
      .set('Authorization', `Bearer ${salesToken}`)
      .attach('logo', Buffer.from('fake-image'), { filename: 'logo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(403);
  });

  it('uploads logo and returns logoUrl for ADMIN (mocked Cloudinary)', async () => {
    const res = await request(app)
      .post(`/organizations/${testOrgId}/logo`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('logo', Buffer.from('fake-image-content'), { filename: 'logo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(200);
    expect(res.body.logoUrl).toBe('https://res.cloudinary.com/test/image/upload/logo.jpg');

    const org = await prisma.organization.findUnique({ where: { id: testOrgId } });
    expect(org!.logoUrl).toBe('https://res.cloudinary.com/test/image/upload/logo.jpg');
  });

  it('SUPER_ADMIN can upload to any org', async () => {
    const res = await request(app)
      .post(`/organizations/${testOrgId}/logo`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('logo', Buffer.from('fake-image-content'), { filename: 'logo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(200);
    expect(res.body.logoUrl).toBeDefined();
  });

  it('returns 401 without token', async () => {
    const res = await request(app)
      .post(`/organizations/${testOrgId}/logo`)
      .attach('logo', Buffer.from('fake-image'), { filename: 'logo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: Run the new tests**

```bash
cd server && npx jest organizations.routes --forceExit
```

Expected: all tests pass

- [ ] **Step 3: Run the full test suite to confirm no regressions**

```bash
npx jest --forceExit
```

Expected: all tests pass

- [ ] **Step 4: Commit backend**

```bash
git add server/src/prisma/schema.prisma \
        server/src/prisma/migrations \
        server/src/config/env.schema.ts \
        server/src/lib/cloudinary.ts \
        server/src/features/organizations/organizations.service.ts \
        server/src/features/organizations/organizations.controller.ts \
        server/src/features/organizations/organizations.routes.ts \
        server/src/features/organizations/organizations.routes.test.ts
git commit -m "feat(orgs): add logo upload via Cloudinary, GET /organizations/current"
```

---

## Task 5: Frontend types, api, hooks

**Files:**
- Modify: `client/src/features/organizations/types.ts`
- Modify: `client/src/features/organizations/api.ts`
- Modify: `client/src/features/organizations/hooks.ts`

- [ ] **Step 1: Add `logoUrl` to the `Organization` type**

Replace `client/src/features/organizations/types.ts`:

```ts
export interface Organization {
  id: string
  name: string
  isActive: boolean
  createdAt: string
  logoUrl?: string | null
}

export interface CurrentOrganization {
  id: string
  name: string
  logoUrl: string | null
}
```

- [ ] **Step 2: Add `getCurrentOrganization` and `uploadOrgLogo` to `api.ts`**

Append to `client/src/features/organizations/api.ts`:

```ts
import type { Organization, CurrentOrganization } from './types'

export async function getCurrentOrganization(): Promise<CurrentOrganization> {
  const { data } = await api.get<CurrentOrganization>('/organizations/current')
  return data
}

export async function uploadOrgLogo(id: string, file: File): Promise<{ logoUrl: string }> {
  const formData = new FormData()
  formData.append('logo', file)
  const { data } = await api.post<{ logoUrl: string }>(`/organizations/${id}/logo`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}
```

Note: the import of `api` from `@/lib/axios` is already at the top of that file. The full updated file is:

```ts
import { api } from '@/lib/axios'
import type { Organization, CurrentOrganization } from './types'

export async function listOrganizations(): Promise<Organization[]> {
  const { data } = await api.get<Organization[]>('/organizations')
  return data
}

export async function createOrganization(name: string): Promise<Organization> {
  const { data } = await api.post<Organization>('/organizations', { name })
  return data
}

export async function createAdminForOrg(orgId: string, email: string, password: string): Promise<void> {
  await api.post(`/organizations/${orgId}/admin`, { email, password })
}

export async function getCurrentOrganization(): Promise<CurrentOrganization> {
  const { data } = await api.get<CurrentOrganization>('/organizations/current')
  return data
}

export async function uploadOrgLogo(id: string, file: File): Promise<{ logoUrl: string }> {
  const formData = new FormData()
  formData.append('logo', file)
  const { data } = await api.post<{ logoUrl: string }>(`/organizations/${id}/logo`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}
```

- [ ] **Step 3: Add `useCurrentOrganization` and `useUploadOrgLogo` to `hooks.ts`**

Replace `client/src/features/organizations/hooks.ts`:

```ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import {
  listOrganizations,
  createOrganization,
  createAdminForOrg,
  getCurrentOrganization,
  uploadOrgLogo,
} from './api'

export function useOrganizations(options?: { enabled?: boolean }) {
  return useQuery({ queryKey: ['organizations'], queryFn: listOrganizations, enabled: options?.enabled ?? true })
}

export function useCreateOrganization() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => createOrganization(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['organizations'] }),
  })
}

export function useCreateAdmin() {
  return useMutation({
    mutationFn: ({ orgId, email, password }: { orgId: string; email: string; password: string }) =>
      createAdminForOrg(orgId, email, password),
  })
}

export function useCurrentOrganization() {
  const { user } = useAuthStore()
  return useQuery({
    queryKey: ['organization', 'current'],
    queryFn: getCurrentOrganization,
    enabled: Boolean(user) && user?.role !== 'SUPER_ADMIN',
    staleTime: 5 * 60 * 1000,
  })
}

export function useUploadOrgLogo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadOrgLogo(id, file),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['organization', 'current'] }),
  })
}
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors

---

## Task 6: `OrganizationSettingsPage`

**Files:**
- Create: `client/src/features/organizations/OrganizationSettingsPage.tsx`

- [ ] **Step 1: Create the settings page**

```tsx
import { useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useCurrentOrganization, useUploadOrgLogo } from './hooks'

export function OrganizationSettingsPage() {
  const { user } = useAuthStore()
  const { data: org, isLoading } = useCurrentOrganization()
  const uploadMutation = useUploadOrgLogo()
  const [preview, setPreview] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setError('Arquivo muito grande. Máximo: 2 MB.')
      return
    }
    setError(null)
    setSuccess(false)
    setSelectedFile(file)
    setPreview(URL.createObjectURL(file))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedFile || !user?.organizationId) return
    setError(null)
    setSuccess(false)
    try {
      await uploadMutation.mutateAsync({ id: user.organizationId, file: selectedFile })
      setSuccess(true)
      setSelectedFile(null)
      setPreview(null)
    } catch {
      setError('Erro ao fazer upload. Tente novamente.')
    }
  }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>

  const currentLogo = preview ?? org?.logoUrl ?? null

  return (
    <div style={{ maxWidth: 480 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Configurações</h1>

      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 8,
          border: '1px solid var(--color-neutral-300)',
          padding: 'var(--space-3)',
        }}
      >
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>Logo da empresa</h2>

        {/* Logo preview */}
        <div
          style={{
            width: 160,
            height: 80,
            border: '1px dashed var(--color-neutral-300)',
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 'var(--space-2)',
            background: 'var(--color-neutral-100)',
            overflow: 'hidden',
          }}
        >
          {currentLogo ? (
            <img
              src={currentLogo}
              alt="Logo da empresa"
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
            />
          ) : (
            <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)' }}>Sem logo</span>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>
              Selecionar imagem (máx. 2 MB)
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              style={{ fontSize: '0.875rem' }}
            />
          </label>

          {error && (
            <p style={{ color: 'var(--color-danger)', fontSize: '0.875rem' }}>{error}</p>
          )}
          {success && (
            <p style={{ color: 'var(--color-success)', fontSize: '0.875rem' }}>Logo atualizado com sucesso!</p>
          )}

          <button
            type="submit"
            disabled={!selectedFile || uploadMutation.isPending}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: !selectedFile || uploadMutation.isPending ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: !selectedFile || uploadMutation.isPending ? 0.6 : 1,
              alignSelf: 'flex-start',
            }}
          >
            {uploadMutation.isPending ? 'Enviando...' : 'Salvar logo'}
          </button>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: no errors

---

## Task 7: Router + sidebar logo

**Files:**
- Modify: `client/src/router/index.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`

- [ ] **Step 1: Add `/settings` route to the router**

In `client/src/router/index.tsx`, add the import:

```ts
import { OrganizationSettingsPage } from '@/features/organizations/OrganizationSettingsPage'
```

Add the route definition after the `organizationsRoute`:

```ts
const settingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
  component: OrganizationSettingsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN') throw redirect({ to: '/' })
  },
})
```

Add `settingsRoute` to the `routeTree` children array:

```ts
const routeTree = rootRoute.addChildren([
  loginRoute,
  authenticatedRoute.addChildren([
    // ...existing routes...
    organizationsRoute,
    settingsRoute,
  ]),
])
```

- [ ] **Step 2: Update `AppLayout.tsx` to fetch and display the org logo**

Replace `client/src/layouts/AppLayout.tsx`:

```tsx
import { Outlet, Link, useNavigate } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/authStore'
import { queryClient } from '@/lib/queryClient'
import { logout as apiLogout } from '@/features/auth/api'
import { useCurrentOrganization } from '@/features/organizations/hooks'

export function AppLayout() {
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const { data: currentOrg } = useCurrentOrganization()

  async function handleLogout() {
    try {
      await apiLogout()
    } catch {
      // ignore — still clear local auth
    }
    queryClient.clear()
    clearAuth()
    void navigate({ to: '/login' })
  }

  const linkStyle: React.CSSProperties = {
    color: 'inherit',
    textDecoration: 'none',
    display: 'block',
    padding: '6px 8px',
    borderRadius: 4,
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: 'var(--font-family)' }}>
      <nav
        style={{
          width: 'var(--sidebar-width)',
          flexShrink: 0,
          background: 'var(--color-primary)',
          color: 'var(--color-surface)',
          padding: 'var(--space-3)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ marginBottom: 'var(--space-3)' }}>
          {currentOrg?.logoUrl ? (
            <img
              src={currentOrg.logoUrl}
              alt={currentOrg.name}
              style={{ maxHeight: 40, maxWidth: '100%', objectFit: 'contain', display: 'block' }}
            />
          ) : (
            <p style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>Constru Manager</p>
          )}
        </div>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          {user?.role === 'SUPER_ADMIN' ? (
            <>
              <li><Link to="/organizations" style={linkStyle}>Organizações</Link></li>
              <li><Link to="/users" style={linkStyle}>Usuários</Link></li>
            </>
          ) : (
            <>
              {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
                <li><Link to="/clients" style={linkStyle}>Clientes</Link></li>
              )}
              {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
                <li><Link to="/products" style={linkStyle}>Produtos</Link></li>
              )}
              {user?.role === 'ADMIN' && (
                <li><Link to="/kits" style={linkStyle}>Kits</Link></li>
              )}
              {user?.role === 'ADMIN' && (
                <li><Link to="/users" style={linkStyle}>Usuários</Link></li>
              )}
              {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
                <li><Link to="/quotes" style={linkStyle}>Orçamentos</Link></li>
              )}
              {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
                <li><Link to="/finance" style={linkStyle}>Financeiro</Link></li>
              )}
              {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
                <li><Link to="/dre" style={linkStyle}>DRE</Link></li>
              )}
              {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
                <li><Link to="/fixed-expenses" style={linkStyle}>Despesas Fixas</Link></li>
              )}
              {user?.role === 'ADMIN' && (
                <li><Link to="/settings" style={linkStyle}>Configurações</Link></li>
              )}
            </>
          )}
        </ul>
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 'var(--space-2)' }}>
          <p style={{ fontSize: '0.75rem', marginBottom: 4, opacity: 0.7 }}>{user?.role}</p>
          <button
            onClick={() => void handleLogout()}
            style={{
              background: 'none',
              border: '1px solid rgba(255,255,255,0.5)',
              color: 'var(--color-surface)',
              padding: '6px var(--space-1)',
              borderRadius: 4,
              cursor: 'pointer',
              width: '100%',
              fontSize: '0.875rem',
            }}
          >
            Sair
          </button>
        </div>
      </nav>
      <main
        style={{
          flex: 1,
          padding: 'var(--space-4)',
          overflow: 'auto',
          background: 'var(--color-neutral-100)',
        }}
      >
        <Outlet />
      </main>
    </div>
  )
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: no errors

- [ ] **Step 4: Commit frontend infrastructure**

```bash
git add client/src/features/organizations/types.ts \
        client/src/features/organizations/api.ts \
        client/src/features/organizations/hooks.ts \
        client/src/features/organizations/OrganizationSettingsPage.tsx \
        client/src/layouts/AppLayout.tsx \
        client/src/router/index.tsx
git commit -m "feat(client): org settings page, logo in sidebar, useCurrentOrganization"
```

---

## Task 8: Logo in PDF

**Files:**
- Modify: `client/src/features/quotes/QuotePDF.ts`
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 1: Update `generateQuotePDF` to accept and render `logoUrl`**

Replace the header section and function signature in `client/src/features/quotes/QuotePDF.ts`.

Change the function signature from:
```ts
export function generateQuotePDF(quote: Quote): void {
```
To:
```ts
export async function generateQuotePDF(quote: Quote, logoUrl?: string | null): Promise<void> {
```

Replace the `// ── Header ──` section (lines 16–28 of the original) with:

```ts
  // ── Header ──────────────────────────────────────────────────────────────────
  if (logoUrl) {
    try {
      const res = await fetch(logoUrl)
      const blob = await res.blob()
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
      const format = dataUrl.split(';')[0].split('/')[1].toUpperCase() as 'JPEG' | 'PNG' | 'WEBP'
      doc.addImage(dataUrl, format, margin, y - 5, 50, 18)
      y += 18
    } catch {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.setTextColor(30, 58, 95)
      doc.text('Constru Manager', margin, y)
      y += 7
    }
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(20)
    doc.setTextColor(30, 58, 95)
    doc.text('Constru Manager', margin, y)
    y += 7
  }
```

Keep the rest of the function unchanged after the header section.

- [ ] **Step 2: Update `QuoteDetailPage` to pass the logo URL**

In `client/src/features/quotes/QuoteDetailPage.tsx`, add the import for `useCurrentOrganization`:

```ts
import { useCurrentOrganization } from '@/features/organizations/hooks'
```

Add the hook call inside `QuoteDetailPage` (after the existing hooks):

```ts
const { data: currentOrg } = useCurrentOrganization()
```

Replace `handleDownloadPDF`:

```ts
async function handleDownloadPDF() {
  if (quote?.activeVersion) await generateQuotePDF(quote, currentOrg?.logoUrl)
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: no errors

- [ ] **Step 4: Commit**

```bash
git add client/src/features/quotes/QuotePDF.ts \
        client/src/features/quotes/QuoteDetailPage.tsx
git commit -m "feat(pdf): render org logo in quote PDF header"
```
