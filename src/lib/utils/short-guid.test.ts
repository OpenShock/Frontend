import { describe, expect, it } from 'vitest';
import { SHORT_GUID_LENGTH, decodeShortGuid, encodeShortGuid } from './short-guid';

const V7 = '019e4c2a-7b1f-7d3e-9a8b-3c5d6e7f8091';
const V4 = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

describe('encodeShortGuid', () => {
  it('always produces 22 Base58 characters', () => {
    for (const guid of [V7, V4, '00000000-0000-0000-0000-000000000000']) {
      const short = encodeShortGuid(guid);
      expect(short).toHaveLength(SHORT_GUID_LENGTH);
      expect(short).toMatch(/^[1-9A-HJ-NP-Za-km-z]+$/);
    }
  });

  it('pads small values with the zero digit', () => {
    expect(encodeShortGuid('00000000-0000-0000-0000-000000000000')).toBe('1'.repeat(22));
    expect(encodeShortGuid('00000000-0000-0000-0000-000000000001')).toBe('1'.repeat(21) + '2');
  });

  it('ignores case', () => {
    expect(encodeShortGuid(V4.toUpperCase())).toBe(encodeShortGuid(V4));
  });

  it('throws on non-GUIDs', () => {
    expect(() => encodeShortGuid('not-a-guid')).toThrow();
  });
});

describe('decodeShortGuid', () => {
  it('round-trips', () => {
    for (const guid of [V7, V4, 'ffffffff-ffff-ffff-ffff-ffffffffffff']) {
      expect(decodeShortGuid(encodeShortGuid(guid))).toBe(guid);
    }
  });

  it('returns lowercase GUIDs', () => {
    expect(decodeShortGuid(encodeShortGuid(V4.toUpperCase()))).toBe(V4);
  });

  it('rejects the wrong length', () => {
    const short = encodeShortGuid(V7);
    expect(decodeShortGuid(short.slice(1))).toBeNull();
    expect(decodeShortGuid(short + '1')).toBeNull();
  });

  it('rejects characters outside the alphabet', () => {
    expect(decodeShortGuid('0' + encodeShortGuid(V7).slice(1))).toBeNull();
    expect(decodeShortGuid('l' + encodeShortGuid(V7).slice(1))).toBeNull();
  });

  it('rejects values above 128 bits', () => {
    expect(decodeShortGuid('z'.repeat(22))).toBeNull();
  });
});
