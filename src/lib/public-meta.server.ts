import type { PublicShareResponse } from '#lib/api/index.js';
import {
  publicGetPublicShare,
  publicGetPublicShareBySlug,
  publicGetUserProfile,
} from '#lib/api/index.js';
import { type PageMeta, toMetaAvatarUrl, toMetaDescription } from '#lib/metadata.js';
import { m } from '#lib/paraglide/messages.js';
import { PUBLIC_SITE_NAME } from '$app/env/public';

// Server loads below only feed link previews.
// The pages still load their own data in the browser, so a failed request here just falls back to the site-wide tags.

const serverRequest = {
  headers: { 'User-Agent': 'OpenShockFrontend/1.0 (ServerSide)' },
  credentials: 'omit',
} as const;

function avatar(user: { name: string; image: string }): PageMeta['image'] {
  return { src: toMetaAvatarUrl(user.image), alt: m.public_meta_avatar_alt({ name: user.name }) };
}

export async function loadProfileMeta(username: string): Promise<PageMeta | undefined> {
  try {
    const { user, profile } = await publicGetUserProfile({ ...serverRequest, path: { username } });
    const pronouns = profile.pronouns?.trim();
    const bio = profile.bio?.trim();
    return {
      type: 'profile',
      title: pronouns
        ? m.public_profile_meta_title_pronouns({ name: user.name, pronouns })
        : user.name,
      description: bio
        ? toMetaDescription(bio)
        : m.public_profile_meta_desc({ name: user.name, siteName: PUBLIC_SITE_NAME }),
      image: avatar(user),
      username: user.name,
    };
  } catch {
    return undefined;
  }
}

function shareMeta(share: PublicShareResponse): PageMeta {
  return {
    type: 'website',
    title: share.name,
    description: m.public_share_meta_desc({ name: share.author.name, siteName: PUBLIC_SITE_NAME }),
    image: avatar(share.author),
  };
}

export async function loadShareMeta(publicShareId: string): Promise<PageMeta | undefined> {
  try {
    const { data } = await publicGetPublicShare({ ...serverRequest, path: { publicShareId } });
    return shareMeta(data);
  } catch {
    return undefined;
  }
}

export async function loadShareBySlugMeta(
  username: string,
  slug: string
): Promise<PageMeta | undefined> {
  try {
    const { data } = await publicGetPublicShareBySlug({
      ...serverRequest,
      path: { username, slug },
    });
    return shareMeta(data);
  } catch {
    return undefined;
  }
}
