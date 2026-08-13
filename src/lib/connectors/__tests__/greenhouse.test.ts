import { describe, it, expect, beforeEach, vi } from 'vitest';
import { greenhouseConnector } from '../greenhouse';
import fixtureData from '../__fixtures__/greenhouse.json';

// Mock global fetch
global.fetch = vi.fn();

describe('greenhouse connector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock fetch to return the fixture data
    (global.fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => fixtureData,
    });
  });

  describe('search()', () => {
    it('should return raw items from the API', async () => {
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.raw).toBeDefined();
      expect(result.raw.length).toBeGreaterThan(0);
      expect(result.raw.length).toBeLessThanOrEqual(10);
    });

    it('should populate FetchMeta with correct structure', async () => {
      const result = await greenhouseConnector.search({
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
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.queriesIssued).toBeGreaterThan(0);
    });

    it('should have itemsReturned matching raw items count', async () => {
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.itemsReturned).toBe(result.raw.length);
    });

    it('should have non-empty blindSpots', async () => {
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.blindSpots.length).toBeGreaterThan(0);
      // Ensure at least one blindspot is about structural limitations
      const structuralBlindSpot = result.meta.blindSpots.some((spot) =>
        spot.includes('Greenhouse connector only covers companies')
      );
      expect(structuralBlindSpot).toBe(true);
    });

    it('should return truncated=true when limit is reached', async () => {
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 1,
      });

      expect(result.meta.truncated).toBe(true);
      expect(result.raw.length).toBeLessThanOrEqual(1);
    });

    it('should have fetchedAt as valid ISO string', async () => {
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 10,
      });

      const date = new Date(result.meta.fetchedAt);
      expect(date.getTime()).toBeGreaterThan(0);
    });
  });

  describe('toRawListing()', () => {
    it('should produce a RawListingInput with string externalId', () => {
      const job = { id: 123, title: 'Test Job' };
      const listing = greenhouseConnector.toRawListing(job);

      expect(listing.externalId).toBeDefined();
      expect(typeof listing.externalId).toBe('string');
      expect(listing.payload).toBe(job);
    });

    it('should convert numeric id to string externalId', () => {
      const job = { id: 5101378008, title: 'Account Executive' };
      const listing = greenhouseConnector.toRawListing(job);

      expect(listing.externalId).toBe('5101378008');
    });

    it('should handle string id', () => {
      const job = { id: '12345', title: 'Test Job' };
      const listing = greenhouseConnector.toRawListing(job);

      expect(listing.externalId).toBe('12345');
    });

    it('should preserve the payload unchanged', () => {
      const job = {
        id: 123,
        title: 'Test Job',
        company_name: 'Test Company',
        location: { name: 'San Francisco' },
      };
      const listing = greenhouseConnector.toRawListing(job);

      expect(listing.payload).toEqual(job);
    });
  });

  describe('integration', () => {
    it('should handle search results with toRawListing', async () => {
      const result = await greenhouseConnector.search({
        keywords: [],
        limit: 10,
      });

      // Should be able to convert all raw items
      const listings = result.raw.map((item) =>
        greenhouseConnector.toRawListing(item)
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
