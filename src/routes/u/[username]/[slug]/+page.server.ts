import { loadShareBySlugMeta } from '#lib/public-meta.server.js';
import { sidebarData } from '#lib/sidebar/cookie.server.js';
import type { PageServerLoad } from './$types';

// Rendered on the server so link previews (Discord, Twitter, ...) get the share's tags.
export const ssr = true;

export const load: PageServerLoad = async ({ params, isDataRequest, cookies }) => {
  // Client-side navigations load the share in the page itself, and only crawlers need the tags.
  if (isDataRequest) return {};
  return { meta: await loadShareBySlugMeta(params.username, params.slug), ...sidebarData(cookies) };
};
