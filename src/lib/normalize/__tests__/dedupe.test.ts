import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { buildDedupeKey, preferCanonical } from '../dedupe';

describe('buildDedupeKey', () => {
  it('creates consistent key for same job', () => {
    const key1 = buildDedupeKey({
      companyName: 'Acme Corp',
      title: 'Senior Software Engineer',
      locationText: 'San Francisco, CA',
      requisitionId: '12345',
    });

    const key2 = buildDedupeKey({
      companyName: 'Acme Corp',
      title: 'Senior Software Engineer',
      locationText: 'San Francisco, CA',
      requisitionId: '12345',
    });

    expect(key1).toBe(key2);
  });

  it('normalizes whitespace and case differences', () => {
    const key1 = buildDedupeKey({
      companyName: 'Acme   Corp',
      title: 'Senior  Software   Engineer',
      locationText: 'San   Francisco, CA',
    });

    const key2 = buildDedupeKey({
      companyName: 'acme corp',
      title: 'SENIOR SOFTWARE ENGINEER',
      locationText: 'san francisco, ca',
    });

    expect(key1).toBe(key2);
  });

  it('strips punctuation for consistency', () => {
    const key1 = buildDedupeKey({
      companyName: "Acme Corp, Inc.",
      title: 'Senior Software Engineer (C++/Rust)',
      locationText: 'San Francisco, CA',
    });

    const key2 = buildDedupeKey({
      companyName: 'Acme Corp Inc',
      title: 'Senior Software Engineer C Rust',
      locationText: 'San Francisco CA',
    });

    expect(key1).toBe(key2);
  });

  it('differentiates jobs with different titles at same company', () => {
    const keyAE = buildDedupeKey({
      companyName: 'Anthropic',
      title: 'Account Executive',
      locationText: 'San Francisco, CA',
    });

    const keySWE = buildDedupeKey({
      companyName: 'Anthropic',
      title: 'Senior Software Engineer',
      locationText: 'San Francisco, CA',
    });

    expect(keyAE).not.toBe(keySWE);
  });

  it('differentiates same title at different locations', () => {
    const keyNY = buildDedupeKey({
      companyName: 'Acme Corp',
      title: 'Product Manager',
      locationText: 'New York, NY',
    });

    const keySF = buildDedupeKey({
      companyName: 'Acme Corp',
      title: 'Product Manager',
      locationText: 'San Francisco, CA',
    });

    expect(keyNY).not.toBe(keySF);
  });

  it('includes requisition ID when present', () => {
    const keyWithReqId = buildDedupeKey({
      companyName: 'Acme Corp',
      title: 'Senior Engineer',
      locationText: 'SF',
      requisitionId: '2024-001',
    });

    const keyWithoutReqId = buildDedupeKey({
      companyName: 'Acme Corp',
      title: 'Senior Engineer',
      locationText: 'SF',
      requisitionId: undefined,
    });

    expect(keyWithReqId).not.toBe(keyWithoutReqId);
  });

  it('handles missing location text gracefully', () => {
    const key = buildDedupeKey({
      companyName: 'Remote Company',
      title: 'Remote Engineer',
      locationText: null,
    });

    expect(key).toContain('remote company');
    expect(key).toContain('remote engineer');
  });

  it('produces deterministic key even with null/undefined fields', () => {
    const key1 = buildDedupeKey({
      companyName: 'Test Corp',
      title: 'Test Role',
      locationText: null,
      requisitionId: undefined,
    });

    const key2 = buildDedupeKey({
      companyName: 'Test Corp',
      title: 'Test Role',
      locationText: null,
      requisitionId: undefined,
    });

    expect(key1).toBe(key2);
  });
});

describe('preferCanonical', () => {
  let greenhouseSource: any;
  let linkedinSource: any;
  let indeedSource: any;

  beforeEach(async () => {
    // Clean up sources
    await db.source.deleteMany({});

    // Create test sources with controlled createdAt times
    const now = new Date();
    const earlier = new Date(now.getTime() - 10000);

    greenhouseSource = await db.source.create({
      data: {
        key: 'greenhouse',
        displayName: 'Greenhouse',
        authBasis: 'public-api',
        createdAt: earlier,
      },
    });

    linkedinSource = await db.source.create({
      data: {
        key: 'linkedin',
        displayName: 'LinkedIn',
        authBasis: 'public-api',
        createdAt: now,
      },
    });

    indeedSource = await db.source.create({
      data: {
        key: 'indeed',
        displayName: 'Indeed',
        authBasis: 'public-api',
        createdAt: new Date(now.getTime() + 10000),
      },
    });
  });

  it('prefers direct company posting over aggregator', async () => {
    const anthropicSource = await db.source.create({
      data: {
        key: 'anthropic-careers',
        displayName: 'Anthropic Careers',
        authBasis: 'public-api',
      },
    });

    const result = preferCanonical(linkedinSource, anthropicSource);
    expect(result.key).toBe('anthropic-careers');
  });

  it('prefers Greenhouse (authorized partnership) over LinkedIn (aggregator)', () => {
    const result = preferCanonical(linkedinSource, greenhouseSource);
    expect(result.key).toBe('greenhouse');
  });

  it('prefers Greenhouse over Indeed', () => {
    const result = preferCanonical(indeedSource, greenhouseSource);
    expect(result.key).toBe('greenhouse');
  });

  it('uses createdAt as tiebreaker for equal-priority sources', () => {
    const result = preferCanonical(linkedinSource, indeedSource);
    // LinkedIn created before Indeed, so should win tiebreaker
    expect(result.key).toBe('linkedin');
  });

  it('handles unknown source keys with default aggregator priority', async () => {
    const unknownSource = await db.source.create({
      data: {
        key: 'unknown-job-board',
        displayName: 'Unknown Board',
        authBasis: 'public-api',
      },
    });

    // Unknown source should have same priority as other aggregators
    const result = preferCanonical(linkedinSource, unknownSource);
    // Both are aggregator-level; tiebreaker is createdAt
    // unknownSource was created later, so linkedinSource should win
    expect(result.key).toBe('linkedin');
  });
});
