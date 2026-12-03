import { describe, expect, it } from 'vitest';
import { isValidSlug, normalizeSlug } from './slug';

describe('isValidSlug', () => {
  it.each(['ab', 'fun', 'fun-times', 'a1-b2-c3', 'x'.repeat(32)])('accepts %s', (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(['', 'a', '-ab', 'ab-', 'a--b', 'Ab', 'with space', 'émoji', 'x'.repeat(33)])(
    'rejects %s',
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    }
  );
});

describe('normalizeSlug', () => {
  it('trims and lowercases', () => {
    expect(normalizeSlug('  Fun-Times ')).toBe('fun-times');
  });
});
