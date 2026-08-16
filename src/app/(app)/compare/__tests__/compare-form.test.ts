import { describe, it, expect } from 'vitest';
import { parseKeywords } from '../compare-form';

describe('parseKeywords', () => {
  it('splits on commas and trims whitespace', () => {
    expect(parseKeywords('backend engineer, react ,  node.js')).toEqual([
      'backend engineer',
      'react',
      'node.js',
    ]);
  });

  it('drops empty entries from stray commas', () => {
    expect(parseKeywords('a,,b,')).toEqual(['a', 'b']);
  });

  it('returns an empty array for blank input', () => {
    expect(parseKeywords('   ')).toEqual([]);
    expect(parseKeywords('')).toEqual([]);
  });
});
