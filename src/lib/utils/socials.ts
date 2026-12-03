import { SocialPlatform, type UserProfileSocial } from '#lib/api/index.js';
import { m } from '#lib/paraglide/messages.js';

export const MAX_SOCIALS = 10;
export const SOCIAL_VALUE_MAX_LENGTH = 256;

export const socialPlatforms = Object.values(SocialPlatform) as SocialPlatform[];

const brandNames: Record<Exclude<SocialPlatform, 'Website'>, string> = {
  Discord: 'Discord',
  X: 'X',
  Bluesky: 'Bluesky',
  Mastodon: 'Mastodon',
  Twitch: 'Twitch',
  YouTube: 'YouTube',
  Kick: 'Kick',
  Reddit: 'Reddit',
  Instagram: 'Instagram',
  TikTok: 'TikTok',
  GitHub: 'GitHub',
  Telegram: 'Telegram',
  FetLife: 'FetLife',
};

export function socialPlatformLabel(platform: SocialPlatform): string {
  return platform === SocialPlatform.Website ? m.profile_social_website() : brandNames[platform];
}

export const socialPlaceholders: Record<SocialPlatform, string> = {
  Website: 'https://example.com',
  Discord: 'username',
  X: 'username',
  Bluesky: 'name.bsky.social',
  Mastodon: '@user@instance.social',
  Twitch: 'username',
  YouTube: '@channel',
  Kick: 'username',
  Reddit: 'username',
  Instagram: 'username',
  TikTok: 'username',
  GitHub: 'username',
  Telegram: 'username',
  FetLife: 'username',
};

const handleProfileUrls: Partial<Record<SocialPlatform, (handle: string) => string>> = {
  X: (h) => `https://x.com/${h}`,
  Bluesky: (h) => `https://bsky.app/profile/${h}`,
  Twitch: (h) => `https://www.twitch.tv/${h}`,
  YouTube: (h) => `https://www.youtube.com/@${h}`,
  Kick: (h) => `https://kick.com/${h}`,
  Reddit: (h) => `https://www.reddit.com/user/${h}`,
  Instagram: (h) => `https://www.instagram.com/${h}`,
  TikTok: (h) => `https://www.tiktok.com/@${h}`,
  GitHub: (h) => `https://github.com/${h}`,
  Telegram: (h) => `https://t.me/${h}`,
};

const MASTODON_HANDLE = /^@?([^@\s/]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i;

/** Trims the value and strips Reddit's `u/` prefix, which the API does not accept. */
export function normalizeSocialValue(platform: SocialPlatform, value: string): string {
  const trimmed = value.trim();
  return platform === SocialPlatform.Reddit ? trimmed.replace(/^\/?u\//i, '') : trimmed;
}

/** Strips a leading `@`, and Reddit's `u/` prefix. */
function cleanHandle(platform: SocialPlatform, value: string): string {
  let handle = value.trim().replace(/^@/, '');
  if (platform === SocialPlatform.Reddit) handle = handle.replace(/^\/?u\//i, '');
  return handle;
}

/** The text shown for a social, e.g. `@name` for handles or the host for websites. */
export function socialDisplayValue(social: UserProfileSocial): string {
  if (social.platform === SocialPlatform.Website) {
    try {
      const url = new URL(social.value);
      return url.host + url.pathname.replace(/\/+$/, '');
    } catch {
      return social.value;
    }
  }
  if (social.platform === SocialPlatform.Mastodon) return social.value;
  return `@${cleanHandle(social.platform, social.value)}`;
}

/**
 * The profile URL for a social, or null when the platform has no stable handle-based URL
 * (Discord, FetLife) or the value is not usable. Only ever returns http(s) URLs.
 */
export function socialUrl(social: UserProfileSocial): string | null {
  if (social.platform === SocialPlatform.Website) {
    try {
      const url = new URL(social.value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
      return null;
    }
  }

  if (social.platform === SocialPlatform.Mastodon) {
    const match = MASTODON_HANDLE.exec(social.value.trim());
    if (!match) return null;
    return `https://${match[2]}/@${encodeURIComponent(match[1])}`;
  }

  const build = handleProfileUrls[social.platform];
  const handle = cleanHandle(social.platform, social.value);
  if (!build || !handle) return null;
  return build(encodeURIComponent(handle));
}

/** Mirrors the backend's SocialValidator, checked against the normalized value. */
export function isValidSocialValue(platform: SocialPlatform, rawValue: string): boolean {
  const value = normalizeSocialValue(platform, rawValue);
  if (!value || value.length > SOCIAL_VALUE_MAX_LENGTH) return false;
  if (/[\s\p{Cc}]/u.test(value)) return false;

  if (platform === SocialPlatform.Website) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
      return false;
    }
  }

  if (platform === SocialPlatform.Mastodon) return MASTODON_HANDLE.test(value);

  return !value.includes('://') && !value.includes('/') && !value.includes('\\');
}
