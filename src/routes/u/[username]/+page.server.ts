import { loadProfileMeta } from '#lib/public-meta.server.js';
import { sidebarData } from '#lib/sidebar/cookie.server.js';
import type { PageServerLoad } from './$types';

// Rendered on the server so link previews (Discord, Twitter, ...) get the profile's tags.
export const ssr = true;

export const load: PageServerLoad = async ({ params, isDataRequest, cookies }) => {
  // Client-side navigations load the profile in the page itself, and only crawlers need the tags.
  if (isDataRequest) return {};
  return { meta: await loadProfileMeta(params.username), ...sidebarData(cookies) };
};
