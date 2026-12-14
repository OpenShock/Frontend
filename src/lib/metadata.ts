import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';
import { PUBLIC_SITE_DESCRIPTION, PUBLIC_SITE_NAME } from '$app/env/public';
import type { ReadonlyURL } from '$app/state';
import { getSiteAssetURL } from './utils/url';

// Square PNG: Discord and other crawlers don't render SVG preview images.
const IconPngAssetURL = getSiteAssetURL('icon-512.png');

/**
 * `PUBLIC_SITE_DESCRIPTION` is used verbatim for every locale when set.
 * Otherwise the description is translated.
 */
export function getSiteDescription(options?: { locale?: Locale }): string {
  if (PUBLIC_SITE_DESCRIPTION) return PUBLIC_SITE_DESCRIPTION;
  return PUBLIC_SITE_NAME.toLowerCase() === 'openshock'
    ? m.landing_meta_description({}, options)
    : m.instance_meta_description({ siteName: PUBLIC_SITE_NAME }, options);
}

/**
 * Link-preview metadata a page provides from its server load, as `data.meta`.
 * The root layout renders it in place of the site-wide tags.
 */
export interface PageMeta {
  type: 'website' | 'profile';
  title: string;
  description: string;
  image: { src: string; alt: string };
  /** Sets `profile:username` when `type` is `profile`. */
  username?: string;
}

export function buildMetaData(url: ReadonlyURL, pageMeta?: PageMeta) {
  if (pageMeta) {
    return { ...pageMeta, url: url.href };
  }

  const image = { src: IconPngAssetURL.href, alt: 'OpenShock Logo' };

  return {
    type: 'website' as const,
    title: PUBLIC_SITE_NAME,
    description: getSiteDescription(),
    image,
    url: url.origin,
    username: undefined,
  };
}

/** A profile's title in link previews and the tab: the name, with pronouns when set. */
export function profileTitle(name: string, pronouns: string | null | undefined): string {
  const trimmed = pronouns?.trim();
  return trimmed ? m.public_profile_meta_title_pronouns({ name, pronouns: trimmed }) : name;
}

/** The longest description link previews show before cutting it off themselves. */
const MAX_DESCRIPTION_LENGTH = 200;

/** Collapses whitespace and shortens text to fit a link-preview description. */
export function toMetaDescription(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= MAX_DESCRIPTION_LENGTH) return flat;
  return flat.slice(0, MAX_DESCRIPTION_LENGTH - 1).trimEnd() + '…';
}

/** A Gravatar avatar URL asking for a size large enough for link previews. */
export function toMetaAvatarUrl(image: string): string {
  try {
    const url = new URL(image);
    if (url.hostname.endsWith('gravatar.com')) url.searchParams.set('s', '256');
    return url.href;
  } catch {
    return image;
  }
}

/** The logo pink, used for the browser theme colour and Discord embed accents. */
export const BRAND_COLOR = '#e14a6d';

/** Discord's limit for a component embed payload, escape sequences included. */
const DISCORD_EMBED_MAX_BYTES = 3000;

/** Escapes Discord markdown so names and bios show as plain text. */
function escapeDiscordMarkdown(text: string): string {
  return text.replace(/[\\*_~`|>#[\]()<:-]/g, '\\$&').replace(/@/g, '@\u200b');
}

/**
 * The `<script>` tag Discord reads for a component embed link preview, built from the same
 * data as the Open Graph tags. Undefined when the payload would exceed Discord's size limit,
 * in which case Discord falls back to the Open Graph preview.
 * See https://docs.discord.com/developers/link-previews/component-embeds
 */
export function buildDiscordComponentEmbed(
  meta: ReturnType<typeof buildMetaData>,
  siteName: string
): string | undefined {
  const title = escapeDiscordMarkdown(meta.title);
  const description = escapeDiscordMarkdown(meta.description);
  const payload = {
    component: {
      type: 17,
      accent_color: parseInt(BRAND_COLOR.slice(1), 16),
      components: [
        {
          type: 9,
          components: [{ type: 10, content: `# ${title}\n${description}` }],
          accessory: {
            type: 11,
            media: { url: meta.image.src },
            description: meta.image.alt.slice(0, 1024),
          },
        },
        { type: 14, spacing: 1 },
        {
          type: 1,
          components: [
            { type: 2, style: 5, label: m.discord_embed_open({ siteName }), url: meta.url },
          ],
        },
      ],
    },
  };

  // `<` is escaped so text in the payload can never close the script tag.
  const json = JSON.stringify(payload).replace(/</g, '\\u003c');
  if (new TextEncoder().encode(json).length > DISCORD_EMBED_MAX_BYTES) return undefined;
  return `<script id="discord:component-embed" type="application/json">${json}</script>`;
}
