/**
 * Route-level tests for POST /api/billing/checkout and POST /api/billing/portal.
 *
 * Both routes previously had zero test coverage. Each test here calls the
 * real exported route handler with a real Request object and reads the real
 * Response, following the pattern established in
 * src/lib/search/__tests__/api.test.ts: requireTenant() is mocked at the
 * module boundary (the one legitimate way to control identity in a route
 * test, since it depends on a real NextAuth session) so the test can
 * simulate no session at all. Everything downstream runs for real.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/lib/tenant', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/tenant')>();
  return { ...actual, requireTenant: vi.fn() };
});
import { requireTenant, UnauthorizedError } from '@/lib/tenant';

import { POST as checkoutPOST } from '../checkout/route';
import { POST as portalPOST } from '../portal/route';

describe('billing routes — unauthenticated requests are rejected', () => {
  beforeEach(() => {
    vi.mocked(requireTenant).mockReset();
    vi.mocked(requireTenant).mockRejectedValue(new UnauthorizedError());
  });

  it('POST /api/billing/checkout returns 401 without a session', async () => {
    const req = new Request('http://localhost/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planKey: 'focus', term: 'month' }),
    });

    const res = await checkoutPOST(req);
    expect(res.status).toBe(401);

    const data = await res.json();
    expect(data.error).toBe('Unauthorized');
  });

  it('POST /api/billing/portal returns 401 without a session', async () => {
    const req = new Request('http://localhost/api/billing/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    const res = await portalPOST(req);
    expect(res.status).toBe(401);

    const data = await res.json();
    expect(data.error).toBe('Unauthorized');
  });
});
