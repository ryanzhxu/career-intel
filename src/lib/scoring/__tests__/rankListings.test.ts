import { describe, it, expect } from 'vitest';
import { rankListings, DIMENSION_NAMES } from '../index';

interface FakeAssessment {
  id: string;
  scores: Array<{ dimension: string; value: number }>;
}

function make(id: string, dimension: string, value: number): FakeAssessment {
  return { id, scores: [{ dimension, value }] };
}

describe('rankListings', () => {
  it('sorts by the named dimension, descending', () => {
    const items = [make('a', 'skills_overlap', 40), make('b', 'skills_overlap', 90), make('c', 'skills_overlap', 10)];
    const ranked = rankListings(items, 'skills_overlap', 'desc');
    expect(ranked.map((i) => i.id)).toEqual(['b', 'a', 'c']);
  });

  it('sorts by the named dimension, ascending', () => {
    const items = [make('a', 'recency', 40), make('b', 'recency', 90), make('c', 'recency', 10)];
    const ranked = rankListings(items, 'recency', 'asc');
    expect(ranked.map((i) => i.id)).toEqual(['c', 'a', 'b']);
  });

  it('sorting by one dimension ignores values under other dimension names', () => {
    // 'a' has a high skills_overlap value but that must not leak into a
    // compensation_fit sort — dimensions never blend into each other.
    const items = [
      { id: 'a', scores: [{ dimension: 'skills_overlap', value: 99 }, { dimension: 'compensation_fit', value: 10 }] },
      { id: 'b', scores: [{ dimension: 'skills_overlap', value: 1 }, { dimension: 'compensation_fit', value: 80 }] },
    ];
    const ranked = rankListings(items, 'compensation_fit', 'desc');
    expect(ranked.map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('does not mutate the input array', () => {
    const items = [make('a', 'recency', 1), make('b', 'recency', 2)];
    const copy = [...items];
    rankListings(items, 'recency', 'desc');
    expect(items).toEqual(copy);
  });

  it('sorts items missing the named dimension to the end, regardless of direction', () => {
    const items: FakeAssessment[] = [{ id: 'a', scores: [] }, make('b', 'recency', 5)];
    expect(rankListings(items, 'recency', 'desc').map((i) => i.id)).toEqual(['b', 'a']);
    expect(rankListings(items, 'recency', 'asc').map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('throws on an unknown dimension name instead of silently blending or defaulting', () => {
    const items = [make('a', 'recency', 1)];
    expect(() => rankListings(items, 'total', 'desc')).toThrow();
    expect(() => rankListings(items, 'overallScore', 'desc')).toThrow();
    expect(() => rankListings(items, 'match', 'desc')).toThrow();
    expect(() => rankListings(items, 'not_a_real_dimension', 'desc')).toThrow();
  });

  it('accepts every one of the 8 real dimension names without throwing', () => {
    for (const dim of DIMENSION_NAMES) {
      const items = [make('a', dim, 1)];
      expect(() => rankListings(items, dim, 'desc')).not.toThrow();
    }
  });
});
