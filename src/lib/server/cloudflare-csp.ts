import { PRIVATE_CLOUDFLARE_CSP_NONCE } from '$app/env/private';
import type { Handle } from '@sveltejs/kit/hooks';

/**
 * Cloudflare JavaScript Detections reads its nonce from the CSP response header.
 * Run after the cache lookup so the Worker
 * stores only SvelteKit's hash-based policy, never a visitor's nonce.
 * https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/
 */
export const cloudflareCspHandle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  if (!PRIVATE_CLOUDFLARE_CSP_NONCE) return response;

  const { headers } = response;
  const policy = headers.get('content-security-policy');
  if (!policy || !headers.get('content-type')?.startsWith('text/html')) return response;

  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  headers.set(
    'content-security-policy',
    policy.replace(/(^|;\s*)script-src\s+/, `$1script-src 'nonce-${nonce}' `)
  );

  // Keep the landing page's browser TTL, but never share the injected script
  // or revalidate it against the ETag of the original, nonce-free document.
  const lifetime = headers.get('cache-control')?.match(/^public,\s*(max-age=\d+)$/i)?.[1];
  headers.set('cache-control', lifetime ? `private, ${lifetime}` : 'private, no-store');
  headers.delete('etag');
  return response;
};
