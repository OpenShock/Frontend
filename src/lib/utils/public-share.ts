import { encodeShortGuid } from './short-guid';

/** Path of a public share: the custom URL when it has a slug, the short GUID link otherwise. */
export function publicSharePath(
  share: { id: string; slug?: string | null; author?: { name: string } },
  ownerName?: string
): `u/${string}/${string}` | `s/${string}` {
  const owner = ownerName ?? share.author?.name;
  if (share.slug && owner) return `u/${encodeURIComponent(owner)}/${share.slug}`;
  return `s/${encodeShortGuid(share.id)}`;
}

export function profilePath(username: string): `u/${string}` {
  return `u/${encodeURIComponent(username)}`;
}
