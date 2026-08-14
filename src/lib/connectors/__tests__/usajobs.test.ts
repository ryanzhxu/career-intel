import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { usajobsConnector } from '../usajobs';
import fixtureData from '../__fixtures__/usajobs.json';

// Mock global fetch
global.fetch = vi.fn();

describe('usajobs connector', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    // Mock fetch to return the fixture data
    (global.fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => fixtureData,
    });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('search()', () => {
    beforeEach(() => {
      // Set required environment variables for normal tests
      process.env.USAJOBS_API_KEY = 'test-api-key';
      process.env.USAJOBS_USER_AGENT = 'test@example.com';
    });

    it('should return raw items from the API', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.raw).toBeDefined();
      expect(result.raw.length).toBeGreaterThan(0);
      expect(result.raw.length).toBeLessThanOrEqual(10);
    });

    it('should populate FetchMeta with correct structure', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      const { meta } = result;
      expect(meta).toBeDefined();
      expect(typeof meta.queriesIssued).toBe('number');
      expect(typeof meta.itemsReturned).toBe('number');
      expect(typeof meta.rateLimited).toBe('boolean');
      expect(typeof meta.truncated).toBe('boolean');
      expect(typeof meta.fetchedAt).toBe('string');
      expect(Array.isArray(meta.blindSpots)).toBe(true);
    });

    it('should have queriesIssued > 0', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.queriesIssued).toBeGreaterThan(0);
    });

    it('should have itemsReturned matching raw items count', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.itemsReturned).toBe(result.raw.length);
    });

    it('should have non-empty blindSpots', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.blindSpots.length).toBeGreaterThan(0);
      // Ensure at least one blindspot is about structural limitations
      const structuralBlindSpot = result.meta.blindSpots.some((spot) =>
        spot.includes('USAJOBS covers US federal government positions only')
      );
      expect(structuralBlindSpot).toBe(true);
    });

    it('should return truncated=true when limit is reached', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 1,
      });

      expect(result.meta.truncated).toBe(true);
      expect(result.raw.length).toBeLessThanOrEqual(1);
    });

    it('should have fetchedAt as valid ISO string', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      const date = new Date(result.meta.fetchedAt);
      expect(date.getTime()).toBeGreaterThan(0);
    });

    it('should degrade gracefully when USAJOBS_API_KEY is unset', async () => {
      delete process.env.USAJOBS_API_KEY;

      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      // Must not throw, return zero items
      expect(result.raw).toBeDefined();
      expect(result.raw.length).toBe(0);
      expect(result.meta.itemsReturned).toBe(0);
      expect(result.meta.queriesIssued).toBe(0);

      // blindSpots must explain the missing key
      expect(result.meta.blindSpots.length).toBeGreaterThan(0);
      const missingKeyBlindSpot = result.meta.blindSpots.some((spot) =>
        spot.includes('USAJOBS was not searched: no API key configured')
      );
      expect(missingKeyBlindSpot).toBe(true);
    });
  });

  describe('toRawListing()', () => {
    it('should produce a RawListingInput with string externalId', () => {
      const job = { MatchedObjectId: 123, JobTitle: 'Test Job' };
      const listing = usajobsConnector.toRawListing(job);

      expect(listing.externalId).toBeDefined();
      expect(typeof listing.externalId).toBe('string');
      expect(listing.payload).toBe(job);
    });

    it('should convert numeric MatchedObjectId to string externalId', () => {
      const job = {
        MatchedObjectId: 398123,
        JobTitle: 'Economist',
      };
      const listing = usajobsConnector.toRawListing(job);

      expect(listing.externalId).toBe('398123');
    });

    it('should handle string MatchedObjectId', () => {
      const job = {
        MatchedObjectId: '12345',
        JobTitle: 'Test Job',
      };
      const listing = usajobsConnector.toRawListing(job);

      expect(listing.externalId).toBe('12345');
    });

    it('should preserve the payload unchanged', () => {
      const job = {
        MatchedObjectId: 123,
        JobTitle: 'Test Job',
        OrganizationName: 'Test Org',
        JobCategory: ['Economics'],
      };
      const listing = usajobsConnector.toRawListing(job);

      expect(listing.payload).toEqual(job);
    });
  });

  describe('integration', () => {
    beforeEach(() => {
      process.env.USAJOBS_API_KEY = 'test-api-key';
      process.env.USAJOBS_USER_AGENT = 'test@example.com';
    });

    it('should handle search results with toRawListing', async () => {
      const result = await usajobsConnector.search({
        keywords: [],
        limit: 10,
      });

      // Should be able to convert all raw items
      const listings = result.raw.map((item) =>
        usajobsConnector.toRawListing(item)
      );

      expect(listings.length).toBe(result.raw.length);
      listings.forEach((listing) => {
        expect(listing.externalId).toBeDefined();
        expect(typeof listing.externalId).toBe('string');
        expect(listing.payload).toBeDefined();
      });
    });
  });
});
