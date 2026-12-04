import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearUnlockToken,
  getUnlockToken,
  isValidSharePassword,
  setUnlockToken,
  unlockHeaders,
} from './public-share-unlock';

describe('unlock tokens', () => {
  beforeEach(() => sessionStorage.clear());

  it('stores tokens per share', () => {
    setUnlockToken('a', 'token-a');
    expect(getUnlockToken('a')).toBe('token-a');
    expect(getUnlockToken('b')).toBeNull();

    clearUnlockToken('a');
    expect(getUnlockToken('a')).toBeNull();
  });

  it('only sends the header when there is a token', () => {
    expect(unlockHeaders(null)).toBeUndefined();
    expect(unlockHeaders('t')).toEqual({ OpenShockPublicShareUnlock: 't' });
  });
});

describe('isValidSharePassword', () => {
  it.each([
    ['abc', false],
    ['abcd', true],
    ['a'.repeat(128), true],
    ['a'.repeat(129), false],
  ])('%s -> %s', (password, expected) => {
    expect(isValidSharePassword(password)).toBe(expected);
  });
});
