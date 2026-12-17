import { sidebarData } from '#lib/sidebar/cookie.server.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies }) => sidebarData(cookies);
