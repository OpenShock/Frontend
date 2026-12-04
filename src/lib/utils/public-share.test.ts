import { describe, expect, it } from 'vitest';
import { profilePath, publicSharePath } from './public-share';
import { encodeShortGuid } from './short-guid';

const id = '01936b2e-6f1c-7a3e-9b2d-4c5e6f708192';

describe('publicSharePath', () => {
  it('uses the custom URL when there is a slug', () => {
    expect(publicSharePath({ id, slug: 'fun', author: { name: 'Luc' } })).toBe('u/Luc/fun');
  });

  it('prefers the explicit owner name', () => {
    expect(publicSharePath({ id, slug: 'fun' }, 'some one')).toBe('u/some%20one/fun');
  });

  it('falls back to the short link', () => {
    expect(publicSharePath({ id, slug: null, author: { name: 'Luc' } })).toBe(
      `s/${encodeShortGuid(id)}`
    );
    expect(publicSharePath({ id, slug: 'fun' })).toBe(`s/${encodeShortGuid(id)}`);
  });
});

describe('profilePath', () => {
  it('encodes the username', () => {
    expect(profilePath('a/b')).toBe('u/a%2Fb');
  });
});
