import { describe, it, expect, beforeEach, vi } from 'vitest';
import { leverConnector } from '../lever';
import fixtureData from '../__fixtures__/lever.json';

// Mock global fetch
global.fetch = vi.fn();

describe('lever connector', () => {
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
      const result = await leverConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.raw).toBeDefined();
      expect(result.raw.length).toBeGreaterThan(0);
      expect(result.raw.length).toBeLessThanOrEqual(10);
    });

    it('should populate FetchMeta with correct structure', async () => {
      const result = await leverConnector.search({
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
      const result = await leverConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.queriesIssued).toBeGreaterThan(0);
    });

    it('should have itemsReturned matching raw items count', async () => {
      const result = await leverConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.itemsReturned).toBe(result.raw.length);
    });

    it('should have non-empty blindSpots', async () => {
      const result = await leverConnector.search({
        keywords: [],
        limit: 10,
      });

      expect(result.meta.blindSpots.length).toBeGreaterThan(0);
      // Ensure at least one blindspot is about structural limitations
      const structuralBlindSpot = result.meta.blindSpots.some((spot) =>
        spot.includes('Lever connector only covers companies')
      );
      expect(structuralBlindSpot).toBe(true);
    });

    it('should return truncated=true when limit is reached', async () => {
      const result = await leverConnector.search({
        keywords: [],
        limit: 1,
      });

      expect(result.meta.truncated).toBe(true);
      expect(result.raw.length).toBeLessThanOrEqual(1);
    });

    it('should have fetchedAt as valid ISO string', async () => {
      const result = await leverConnector.search({
        keywords: [],
        limit: 10,
      });

      const date = new Date(result.meta.fetchedAt);
      expect(date.getTime()).toBeGreaterThan(0);
    });
  });

  describe('toRawListing()', () => {
    it('should produce a RawListingInput with string externalId', () => {
      const posting = { id: '123', text: 'Test Posting' };
      const listing = leverConnector.toRawListing(posting);

      expect(listing.externalId).toBeDefined();
      expect(typeof listing.externalId).toBe('string');
      expect(listing.payload).toBe(posting);
    });

    it('should convert string id to string externalId', () => {
      const posting = { id: '07d8d17e-f7fa-40a3-9f17-5f3b4a8c1234', text: 'Product Manager' };
      const listing = leverConnector.toRawListing(posting);

      expect(listing.externalId).toBe('07d8d17e-f7fa-40a3-9f17-5f3b4a8c1234');
    });

    it('should handle numeric id', () => {
      const posting = { id: 12345, text: 'Test Posting' };
      const listing = leverConnector.toRawListing(posting);

      expect(listing.externalId).toBe('12345');
    });

    it('should preserve the payload unchanged', () => {
      const posting = {
        id: '07d8d17e-f7fa-40a3-9f17-5f3b4a8c1234',
        text: 'Product Manager',
        categories: {
          department: 'Product',
          level: 'Mid-Level',
        },
      };
      const listing = leverConnector.toRawListing(posting);

      expect(listing.payload).toEqual(posting);
    });
  });

  describe('integration', () => {
    it('should handle search results with toRawListing', async () => {
      const result = await leverConnector.search({
        keywords: [],
        limit: 10,
      });

      // Should be able to convert all raw items
      const listings = result.raw.map((item) =>
        leverConnector.toRawListing(item)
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
