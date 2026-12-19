import { afterEach, expect, it, vi } from 'vitest';
import { cloudflareCspHandle } from './cloudflare-csp.js';

const env = vi.hoisted(() => ({ PRIVATE_CLOUDFLARE_CSP_NONCE: true }));
vi.mock('$app/env/private', () => env);

const policy = "default-src 'self'; script-src 'self' 'sha256-abc='; object-src 'none'";
const cached = new Response('page', {
  headers: {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': policy,
    'cache-control': 'public, max-age=300',
    etag: '"page"',
  },
});

function serve(response = cached, origin = 'https://selfhost.example') {
  return cloudflareCspHandle({
    event: { url: new URL(origin) } as Parameters<typeof cloudflareCspHandle>[0]['event'],
    resolve: async () => response.clone(),
  });
}

afterEach(() => {
  env.PRIVATE_CLOUDFLARE_CSP_NONCE = true;
  vi.unstubAllGlobals();
});

it('adds a different nonce to each delivery of the same cached HTML', async () => {
  vi.stubGlobal('caches', { default: {} });
  const first = await serve();
  const second = await serve();
  const csp = first.headers.get('content-security-policy')!;
  expect(csp).toMatch(/'nonce-[A-Za-z0-9+/]{22}=='/);
  expect(csp.replace(/'nonce-[^']+' /, '')).toBe(policy);
  expect(second.headers.get('content-security-policy')).not.toBe(csp);
  expect(first.headers.get('cache-control')).toBe('private, max-age=300');
  expect(first.headers.has('etag')).toBe(false);
  expect(cached.headers.get('content-security-policy')).toBe(policy);
});

it('supports self-hosted servers without the Worker Cache API', async () => {
  vi.stubGlobal('caches', undefined);
  expect((await serve()).headers.get('content-security-policy')).toContain("'nonce-");
});

it('leaves HTML unchanged when disabled even on the production Worker', async () => {
  env.PRIVATE_CLOUDFLARE_CSP_NONCE = false;
  vi.stubGlobal('caches', { default: {} });
  const response = await serve(cached, 'https://openshock.app');
  expect(response.headers.get('content-security-policy')).toBe(policy);
  expect(response.headers.get('etag')).toBe('"page"');
  expect(response.headers.get('cache-control')).toBe('public, max-age=300');
});

it('leaves non-HTML responses alone', async () => {
  const data = cached.clone();
  data.headers.set('content-type', 'application/json');
  expect((await serve(data)).headers.get('cache-control')).toBe('public, max-age=300');
});

it('prevents storage of nonce-bearing HTML without an explicit cache lifetime', async () => {
  vi.stubGlobal('caches', { default: {} });
  const page = cached.clone();
  page.headers.delete('cache-control');
  const response = await serve(page);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(response.headers.has('etag')).toBe(false);
});
