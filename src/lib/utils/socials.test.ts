import { SocialPlatform } from '#lib/api/index.js';
import { describe, expect, it } from 'vitest';
import { isValidSocialValue, normalizeSocialValue, socialDisplayValue, socialUrl } from './socials';

describe('socialUrl', () => {
  it.each([
    [SocialPlatform.X, '@someone', 'https://x.com/someone'],
    [SocialPlatform.Bluesky, 'someone.bsky.social', 'https://bsky.app/profile/someone.bsky.social'],
    [SocialPlatform.YouTube, '@channel', 'https://www.youtube.com/@channel'],
    [SocialPlatform.Reddit, 'u/someone', 'https://www.reddit.com/user/someone'],
    [SocialPlatform.TikTok, 'someone', 'https://www.tiktok.com/@someone'],
    [SocialPlatform.Mastodon, '@user@mastodon.social', 'https://mastodon.social/@user'],
    [SocialPlatform.Website, 'https://example.org/me', 'https://example.org/me'],
  ])('%s %s -> %s', (platform, value, expected) => {
    expect(socialUrl({ platform, value })).toBe(expected);
  });

  it('has no link for platforms without handle URLs', () => {
    expect(socialUrl({ platform: SocialPlatform.Discord, value: 'someone' })).toBeNull();
    expect(socialUrl({ platform: SocialPlatform.FetLife, value: 'someone' })).toBeNull();
  });

  it('never links non-http websites', () => {
    expect(
      socialUrl({ platform: SocialPlatform.Website, value: 'javascript:alert(1)' })
    ).toBeNull();
  });

  it('encodes handles', () => {
    expect(socialUrl({ platform: SocialPlatform.GitHub, value: 'a?b#c' })).toBe(
      'https://github.com/a%3Fb%23c'
    );
  });

  it('rejects malformed mastodon handles', () => {
    expect(socialUrl({ platform: SocialPlatform.Mastodon, value: 'justuser' })).toBeNull();
  });
});

describe('socialDisplayValue', () => {
  it('prefixes handles with @ once', () => {
    expect(socialDisplayValue({ platform: SocialPlatform.X, value: '@someone' })).toBe('@someone');
    expect(socialDisplayValue({ platform: SocialPlatform.X, value: 'someone' })).toBe('@someone');
  });

  it('shows websites without the scheme', () => {
    expect(
      socialDisplayValue({ platform: SocialPlatform.Website, value: 'https://example.org/me/' })
    ).toBe('example.org/me');
  });
});

describe('isValidSocialValue', () => {
  it.each([
    [SocialPlatform.Website, 'https://example.org', true],
    [SocialPlatform.Website, 'example.org', false],
    [SocialPlatform.Website, 'javascript:alert(1)', false],
    [SocialPlatform.Discord, 'someone', true],
    [SocialPlatform.Discord, 'has space', false],
    [SocialPlatform.X, 'https://x.com/someone', false],
    [SocialPlatform.Mastodon, '@user@mastodon.social', true],
    [SocialPlatform.Mastodon, 'justuser', false],
    [SocialPlatform.Reddit, 'u/someone', true],
    [SocialPlatform.Reddit, 'someone', true],
    [SocialPlatform.X, 'a/b', false],
    [SocialPlatform.X, '', false],
  ])('%s %s -> %s', (platform, value, expected) => {
    expect(isValidSocialValue(platform, value)).toBe(expected);
  });
});

describe('normalizeSocialValue', () => {
  it('strips the reddit u/ prefix', () => {
    expect(normalizeSocialValue(SocialPlatform.Reddit, ' u/someone ')).toBe('someone');
    expect(normalizeSocialValue(SocialPlatform.Reddit, '/u/someone')).toBe('someone');
  });

  it('only trims other platforms', () => {
    expect(normalizeSocialValue(SocialPlatform.X, ' @someone ')).toBe('@someone');
  });
});
