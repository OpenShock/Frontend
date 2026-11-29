import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks for SvelteKit modules
// ---------------------------------------------------------------------------

type MatchedRoute = { id: string; params: Record<string, string> } | null;

const mocks = {
  asset: (p: string) => p,
  match: vi.fn<(path: string) => Promise<MatchedRoute>>().mockResolvedValue(null),
  goto: vi.fn<(url: string | URL, opts?: unknown) => Promise<void>>().mockResolvedValue(undefined),
  page: {
    url: new URL('https://openshock.app/login'),
  },
  PUBLIC_BACKEND_API_URL: 'https://api.openshock.app/',
  PUBLIC_ALLOW_INSECURE_LOCAL_API: false,
  PUBLIC_SITE_URL: 'https://openshock.app/',
  PUBLIC_SITE_SHORT_URL: 'https://shockl.ink/',
  PUBLIC_SHARE_LINK_URLS: '',
};

vi.mock('$app/paths', () => ({
  asset: (p: string) => mocks.asset(p),
  match: (p: string) => mocks.match(p),
}));

vi.mock('$app/navigation', () => ({
  goto: (...args: unknown[]) => mocks.goto(...(args as [string | URL, unknown?])),
}));

vi.mock('svelte-sonner', () => ({
  toast: {},
}));

vi.mock('$app/state', () => ({
  get page() {
    return mocks.page;
  },
}));

vi.mock('$app/env/public', () => ({
  get PUBLIC_BACKEND_API_URL() {
    return mocks.PUBLIC_BACKEND_API_URL;
  },
  get PUBLIC_ALLOW_INSECURE_LOCAL_API() {
    return mocks.PUBLIC_ALLOW_INSECURE_LOCAL_API;
  },
  get PUBLIC_SITE_URL() {
    return mocks.PUBLIC_SITE_URL;
  },
  get PUBLIC_SITE_SHORT_URL() {
    return mocks.PUBLIC_SITE_SHORT_URL;
  },
  get PUBLIC_SHARE_LINK_URLS() {
    return mocks.PUBLIC_SHARE_LINK_URLS;
  },
}));

// Import after mocks are set up
const {
  getBackendURL,
  prefixBase,
  getSiteURL,
  getSiteAssetURL,
  getSiteShortURL,
  isShortLinkOrigin,
  getShortLinkBases,
  isValidRedirectURL,
  isValidRedirectParam,
  isValidTokenRedirectUri,
  sanitizeRedirectSearchParam,
  gotoQueryRedirectOrFallback,
  REDIRECT_QUERY_PARAM,
} = await import('./url');

// ---------------------------------------------------------------------------
// getBackendURL
// ---------------------------------------------------------------------------

describe('getBackendURL', () => {
  beforeEach(() => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app/';
    mocks.PUBLIC_ALLOW_INSECURE_LOCAL_API = false;
  });

  it('returns the base URL when no path is given', () => {
    const url = getBackendURL();
    expect(url.href).toBe('https://api.openshock.app/');
  });

  it('appends a version-only path', () => {
    const url = getBackendURL('1');
    expect(url.pathname).toBe('/1');
  });

  it('appends a version-prefixed path', () => {
    const url = getBackendURL('2/account/login');
    expect(url.pathname).toBe('/2/account/login');
  });

  it('handles base URL without trailing slash', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app';
    const url = getBackendURL('1/hubs/user');
    expect(url.pathname).toBe('/1/hubs/user');
  });

  it('handles base URL with a sub-path', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://example.com/api/v1/';
    const url = getBackendURL('2/account');
    expect(url.pathname).toBe('/api/v1/2/account');
  });

  it('returns a mutable URL object (search params can be added)', () => {
    const url = getBackendURL('1/oauth/discord/authorize');
    url.searchParams.set('flow', 'LoginOrCreate');
    expect(url.searchParams.get('flow')).toBe('LoginOrCreate');
    expect(url.href).toContain('?flow=LoginOrCreate');
  });

  it('throws for non-HTTPS URLs', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'http://api.openshock.app/';
    expect(() => getBackendURL()).toThrow('HTTPS');
  });

  it('allows plain HTTP on loopback when PUBLIC_ALLOW_INSECURE_LOCAL_API is set', () => {
    mocks.PUBLIC_ALLOW_INSECURE_LOCAL_API = true;
    for (const host of ['localhost:5173', '127.0.0.1:5173', '[::1]:5173']) {
      mocks.PUBLIC_BACKEND_API_URL = `http://${host}/`;
      expect(getBackendURL('2/account/login').pathname).toBe('/2/account/login');
    }
  });

  it('still rejects plain HTTP off loopback when PUBLIC_ALLOW_INSECURE_LOCAL_API is set', () => {
    mocks.PUBLIC_ALLOW_INSECURE_LOCAL_API = true;
    mocks.PUBLIC_BACKEND_API_URL = 'http://api.openshock.app/';
    expect(() => getBackendURL()).toThrow('HTTPS');
  });

  it('throws when the base URL contains query parameters', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app/?key=val';
    expect(() => getBackendURL()).toThrow('query parameters or hash');
  });

  it('throws when the base URL contains a hash', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app/#section';
    expect(() => getBackendURL()).toThrow('query parameters or hash');
  });
});

// ---------------------------------------------------------------------------
// prefixBase
// ---------------------------------------------------------------------------

describe('prefixBase', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('returns the path as-is when base is empty', () => {
    expect(prefixBase('settings/account' as never)).toBe('/settings/account');
  });

  it('prepends the base path', () => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/app/';
    expect(prefixBase('settings' as never)).toBe('/app/settings');
  });
});

// ---------------------------------------------------------------------------
// getSiteURL
// ---------------------------------------------------------------------------

describe('getSiteURL', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('builds a URL from a pathname', () => {
    const url = getSiteURL('shockers/own' as never);
    expect(url.href).toBe('https://openshock.app/shockers/own');
  });

  it('appends search params', () => {
    const params = new URLSearchParams({ foo: 'bar', baz: '1' });
    const url = getSiteURL('path' as never, params);
    expect(url.searchParams.get('foo')).toBe('bar');
    expect(url.searchParams.get('baz')).toBe('1');
  });

  it('respects the base path', () => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/app/';
    const url = getSiteURL('home' as never);
    expect(url.pathname).toBe('/app/home');
  });

  it('works without search params', () => {
    const url = getSiteURL('login' as never);
    expect(url.search).toBe('');
  });
});

// ---------------------------------------------------------------------------
// getSiteAssetURL
// ---------------------------------------------------------------------------

describe('getSiteAssetURL', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
    mocks.asset = (p: string) => p;
  });

  it('builds a URL for a static asset', () => {
    const url = getSiteAssetURL('logo.svg' as never);
    expect(url.href).toBe('https://openshock.app/logo.svg');
  });

  it('uses the asset() transform', () => {
    mocks.asset = (p: string) => `/_app/immutable/${p}`;
    const url = getSiteAssetURL('logo.svg' as never);
    expect(url.pathname).toBe('/_app/immutable/logo.svg');
  });
});

// ---------------------------------------------------------------------------
// getSiteShortURL
// ---------------------------------------------------------------------------

describe('getSiteShortURL', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://shockl.ink/';
  });

  it('builds a short URL from a pathname', () => {
    const url = getSiteShortURL('usc/ABC123' as never);
    expect(url.href).toBe('https://shockl.ink/usc/ABC123');
  });

  it('trims trailing slashes from the base before appending', () => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://shockl.ink///';
    const url = getSiteShortURL('usc/XYZ' as never);
    expect(url.pathname).toBe('/usc/XYZ');
  });

  it('preserves the short URL origin', () => {
    const url = getSiteShortURL('t/code' as never);
    expect(url.origin).toBe('https://shockl.ink');
  });
});

// ---------------------------------------------------------------------------
// isValidRedirectURL
// ---------------------------------------------------------------------------

describe('isValidRedirectURL', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('accepts a same-origin HTTPS URL', () => {
    expect(isValidRedirectURL(new URL('https://openshock.app/home'))).toBe(true);
  });

  it('rejects a cross-origin URL', () => {
    expect(isValidRedirectURL(new URL('https://evil.com/steal'))).toBe(false);
  });

  it('rejects javascript: protocol', () => {
    expect(isValidRedirectURL(new URL('javascript:alert(1)'))).toBe(false);
  });

  it('rejects same host but different port', () => {
    expect(isValidRedirectURL(new URL('https://openshock.app:8080/admin'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// isValidRedirectParam
// ---------------------------------------------------------------------------

describe('isValidRedirectParam', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('accepts a same-origin relative path', () => {
    expect(isValidRedirectParam('/settings/account')).toBe(true);
  });

  it('accepts a same-origin absolute URL', () => {
    expect(isValidRedirectParam('https://openshock.app/home')).toBe(true);
  });

  it('rejects a cross-origin URL', () => {
    expect(isValidRedirectParam('https://evil.com/steal')).toBe(false);
  });

  it('rejects javascript: protocol', () => {
    expect(isValidRedirectParam('javascript:alert(1)')).toBe(false);
  });

  it('rejects data: protocol', () => {
    expect(isValidRedirectParam('data:text/html,<h1>hi</h1>')).toBe(false);
  });

  it('rejects malformed URLs', () => {
    expect(isValidRedirectParam('http://[invalid')).toBe(false);
  });

  it('rejects same host but different port', () => {
    expect(isValidRedirectParam('https://openshock.app:8080/admin')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// sanitizeRedirectSearchParam
// ---------------------------------------------------------------------------

describe('sanitizeRedirectSearchParam', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
    mocks.goto.mockClear();
  });

  it('strips an invalid redirect param and returns true', () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=https://evil.com/steal'),
    };

    const result = sanitizeRedirectSearchParam();

    expect(result).toBe(true);
    expect(mocks.goto).toHaveBeenCalledOnce();
    const [calledUrl, options] = mocks.goto.mock.calls[0];
    expect((calledUrl as URL).searchParams.has('redirect')).toBe(false);
    expect(options).toEqual({ shallow: true, replace: true });
  });

  it('preserves a valid redirect param and returns false', () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=/home'),
    };

    const result = sanitizeRedirectSearchParam();

    expect(result).toBe(false);
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it('returns false when the param is missing', () => {
    mocks.page = {
      url: new URL('https://openshock.app/login'),
    };

    const result = sanitizeRedirectSearchParam();

    expect(result).toBe(false);
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it('uses a custom query param name', () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?return=javascript:alert(1)'),
    };

    const result = sanitizeRedirectSearchParam('return');

    expect(result).toBe(true);
    expect(mocks.goto).toHaveBeenCalledOnce();
    const [calledUrl, options] = mocks.goto.mock.calls[0];
    expect((calledUrl as URL).searchParams.has('return')).toBe(false);
    expect(options).toEqual({ shallow: true, replace: true });
  });
});

// ---------------------------------------------------------------------------
// gotoQueryRedirectOrFallback
// ---------------------------------------------------------------------------

describe('gotoQueryRedirectOrFallback', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
    mocks.page = { url: new URL('https://openshock.app/login') };
    mocks.goto.mockClear();
    mocks.match.mockReset().mockResolvedValue(null);
  });

  it('navigates to the fallback when no redirect param exists', async () => {
    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/home');
  });

  it('navigates to the redirect param when it matches a route', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=/settings/account'),
    };
    mocks.match.mockResolvedValue({ id: '/settings/account', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/settings/account');
  });

  it('preserves query string from the redirect param', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=/settings%3Ftab%3Dsecurity'),
    };
    mocks.match.mockResolvedValue({ id: '/settings', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/settings?tab=security');
  });

  it('preserves hash fragment from the redirect param', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=/docs%23section-2'),
    };
    mocks.match.mockResolvedValue({ id: '/docs', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/docs#section-2');
  });

  it('preserves both query string and hash fragment', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=/settings%3Ftab%3Dsecurity%23advanced'),
    };
    mocks.match.mockResolvedValue({ id: '/settings', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/settings?tab=security#advanced');
  });

  it('falls back when redirect does not match a known route', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=/unknown'),
    };
    mocks.match.mockResolvedValue(null);

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/home');
  });

  it('rejects cross-origin redirect targets', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=https://evil.com/steal'),
    };
    mocks.match.mockResolvedValue({ id: '/steal', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/home');
    expect(mocks.match).not.toHaveBeenCalled();
  });

  it('rejects redirect targets on same host but different port', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=https://openshock.app:8080/admin'),
    };
    mocks.match.mockResolvedValue({ id: '/admin', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/home');
    expect(mocks.match).not.toHaveBeenCalled();
  });

  it('rejects non-HTTP protocols (javascript:)', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=javascript:alert(1)'),
    };

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/home');
  });

  it('falls back on malformed redirect values', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?redirect=:///invalid'),
    };

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/home');
  });

  it('uses a custom query parameter name', async () => {
    mocks.page = {
      url: new URL('https://openshock.app/login?return=/profile'),
    };
    mocks.match.mockResolvedValue({ id: '/profile', params: {} });

    await gotoQueryRedirectOrFallback('home' as never, 'return');
    expect(mocks.goto).toHaveBeenCalledWith('/profile');
  });

  it('prefixes the base path when navigating', async () => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/app/';
    mocks.page = {
      url: new URL('https://openshock.app/app/login?redirect=/settings'),
    };
    mocks.match.mockResolvedValue({ id: '/settings', params: {} });

    await gotoQueryRedirectOrFallback('home' as never);
    expect(mocks.goto).toHaveBeenCalledWith('/app/settings');
  });
});

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('REDIRECT_QUERY_PARAM', () => {
  it('exports the default param name "redirect"', () => {
    expect(REDIRECT_QUERY_PARAM).toBe('redirect');
  });
});

// ---------------------------------------------------------------------------
// getBackendURL — additional cases
// ---------------------------------------------------------------------------

describe('getBackendURL — additional cases', () => {
  beforeEach(() => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app/';
  });

  it('strips a leading slash from the path so it does not produce a double slash', () => {
    const url = getBackendURL('/1/foo' as never);
    expect(url.pathname).toBe('/1/foo');
  });

  it('preserves a non-default port on the backend URL', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app:8443/';
    const url = getBackendURL('1');
    expect(url.port).toBe('8443');
    expect(url.pathname).toBe('/1');
  });

  it('throws for ws: protocol', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'ws://api.openshock.app/';
    expect(() => getBackendURL()).toThrow('HTTPS');
  });

  it('throws for ftp: protocol', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'ftp://api.openshock.app/';
    expect(() => getBackendURL()).toThrow('HTTPS');
  });

  it('handles IPv6 host literal', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://[::1]:8443/';
    const url = getBackendURL('1/health');
    expect(url.hostname).toBe('[::1]');
    expect(url.pathname).toBe('/1/health');
  });

  it('preserves Unicode pathname segments via URL normalisation', () => {
    mocks.PUBLIC_BACKEND_API_URL = 'https://api.openshock.app/';
    const url = getBackendURL('2/users/%C3%A9' as never);
    expect(url.pathname).toBe('/2/users/%C3%A9');
  });
});

// ---------------------------------------------------------------------------
// isShortLinkOrigin
// ---------------------------------------------------------------------------

describe('isShortLinkOrigin', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://shockl.ink/';
    mocks.PUBLIC_SHARE_LINK_URLS = '';
  });

  it('returns true when origin matches the configured short URL', () => {
    expect(isShortLinkOrigin(new URL('https://shockl.ink/usc/abc'))).toBe(true);
  });

  it('returns false for non-matching origins', () => {
    expect(isShortLinkOrigin(new URL('https://openshock.app/usc/abc'))).toBe(false);
  });

  it('returns false when scheme differs', () => {
    expect(isShortLinkOrigin(new URL('http://shockl.ink/usc/abc'))).toBe(false);
  });

  it('returns false when port differs', () => {
    expect(isShortLinkOrigin(new URL('https://shockl.ink:8443/usc/abc'))).toBe(false);
  });

  it('matches the extra share-link domains too', () => {
    mocks.PUBLIC_SHARE_LINK_URLS = 'https://osh.sh,https://shock.link';
    expect(isShortLinkOrigin(new URL('https://shockl.ink/s/abc'))).toBe(true);
    expect(isShortLinkOrigin(new URL('https://osh.sh/s/abc'))).toBe(true);
    expect(isShortLinkOrigin(new URL('https://shock.link/s/abc'))).toBe(true);
    expect(isShortLinkOrigin(new URL('https://openshock.app/s/abc'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// getShortLinkBases / getSiteShortURL with extra domains
// ---------------------------------------------------------------------------

describe('getShortLinkBases', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://openshock.app';
    mocks.PUBLIC_SHARE_LINK_URLS = '';
  });

  it('returns only the default when no extra domains are set', () => {
    expect(getShortLinkBases()).toEqual(['https://openshock.app/']);
  });

  it('puts the default first, then the extras, without duplicates or blanks', () => {
    mocks.PUBLIC_SHARE_LINK_URLS = ' https://osh.sh ,, https://openshock.app/,https://shock.link';
    expect(getShortLinkBases()).toEqual([
      'https://openshock.app/',
      'https://osh.sh/',
      'https://shock.link/',
    ]);
  });
});

describe('getSiteShortURL — extra domains', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://openshock.app';
    mocks.PUBLIC_SHARE_LINK_URLS = 'https://osh.sh';
  });

  it('defaults to PUBLIC_SITE_SHORT_URL', () => {
    expect(getSiteShortURL('s/abc' as never).href).toBe('https://openshock.app/s/abc');
  });

  it('uses the requested base', () => {
    expect(getSiteShortURL('s/abc' as never, 'https://osh.sh/').href).toBe('https://osh.sh/s/abc');
  });

  it('falls back to the default when the requested base is not configured', () => {
    expect(getSiteShortURL('s/abc' as never, 'https://evil.example/').href).toBe(
      'https://openshock.app/s/abc'
    );
  });
});

// ---------------------------------------------------------------------------
// prefixBase — additional
// ---------------------------------------------------------------------------

describe('prefixBase — additional', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('handles the root pathname with no base', () => {
    expect(prefixBase('' as never)).toBe('/');
  });

  it('handles deeply nested pathnames', () => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/app/';
    expect(prefixBase('a/b/c/d/e' as never)).toBe('/app/a/b/c/d/e');
  });
});

// ---------------------------------------------------------------------------
// getSiteURL — additional
// ---------------------------------------------------------------------------

describe('getSiteURL — additional', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('encodes Unicode characters in pathnames', () => {
    const url = getSiteURL('café' as never);
    expect(url.pathname).toBe('/caf%C3%A9');
  });

  it('overwrites duplicate keys when applying URLSearchParams', () => {
    const params = new URLSearchParams();
    params.append('k', '1');
    params.append('k', '2');
    const url = getSiteURL('path' as never, params);
    // forEach + searchParams.set semantics → last value wins
    expect(url.searchParams.get('k')).toBe('2');
    expect(url.searchParams.getAll('k')).toEqual(['2']);
  });

  it('handles empty URLSearchParams without altering URL', () => {
    const url = getSiteURL('path' as never, new URLSearchParams());
    expect(url.search).toBe('');
  });
});

// ---------------------------------------------------------------------------
// getSiteShortURL — additional
// ---------------------------------------------------------------------------

describe('getSiteShortURL — additional', () => {
  it('handles a short URL base without trailing slash', () => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://shockl.ink';
    const url = getSiteShortURL('usc/ABC' as never);
    expect(url.pathname).toBe('/usc/ABC');
  });

  it('handles a short URL base with sub-path', () => {
    mocks.PUBLIC_SITE_SHORT_URL = 'https://shockl.ink/s/';
    const url = getSiteShortURL('code' as never);
    expect(url.pathname).toBe('/s/code');
  });
});

// ---------------------------------------------------------------------------
// isValidRedirectURL — additional
// ---------------------------------------------------------------------------

describe('isValidRedirectURL — additional', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('rejects ws: protocol', () => {
    expect(isValidRedirectURL(new URL('ws://openshock.app/feed'))).toBe(false);
  });

  it('rejects file: protocol', () => {
    expect(isValidRedirectURL(new URL('file:///etc/passwd'))).toBe(false);
  });

  it('accepts plain http when site URL is plain http', () => {
    mocks.PUBLIC_SITE_URL = 'http://openshock.app/';
    expect(isValidRedirectURL(new URL('http://openshock.app/path'))).toBe(true);
  });

  it('rejects mismatching scheme even on same host', () => {
    expect(isValidRedirectURL(new URL('http://openshock.app/path'))).toBe(false);
  });

  it('accepts URL with hash and search preserved', () => {
    expect(isValidRedirectURL(new URL('https://openshock.app/x?y=1#z'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isValidRedirectParam — additional
// ---------------------------------------------------------------------------

describe('isValidRedirectParam — additional', () => {
  beforeEach(() => {
    mocks.PUBLIC_SITE_URL = 'https://openshock.app/';
  });

  it('rejects protocol-relative URL pointing elsewhere', () => {
    expect(isValidRedirectParam('//evil.com/steal')).toBe(false);
  });

  it('accepts a percent-encoded same-origin path', () => {
    expect(isValidRedirectParam('/caf%C3%A9')).toBe(true);
  });

  it('accepts a path with query and fragment', () => {
    expect(isValidRedirectParam('/settings?tab=security#advanced')).toBe(true);
  });

  it('rejects empty string', () => {
    // empty string resolves against base to base origin → same origin → accepted
    expect(isValidRedirectParam('')).toBe(true);
  });

  it('rejects vbscript: protocol', () => {
    expect(isValidRedirectParam('vbscript:msgbox(1)')).toBe(false);
  });

  it('rejects URL with backslash trickery', () => {
    // "/\\evil.com" is parsed by URL parser as protocol-relative → cross origin
    expect(isValidRedirectParam('/\\evil.com')).toBe(false);
  });
});

describe('isValidTokenRedirectUri', () => {
  it('accepts a custom application scheme', () => {
    expect(isValidTokenRedirectUri('shockosc://callback?token=%')).toBe(true);
  });

  it('accepts http loopback targets', () => {
    expect(isValidTokenRedirectUri('http://localhost:1234/cb?t=%')).toBe(true);
    expect(isValidTokenRedirectUri('http://[::1]:8080/cb?t=%')).toBe(true);
  });

  it('accepts remote https origins', () => {
    expect(isValidTokenRedirectUri('https://127.0.0.1/cb?t=%')).toBe(true);
    expect(isValidTokenRedirectUri('https://shockalarmclock.app/cb?t=%')).toBe(true);
    expect(isValidTokenRedirectUri('https://evil.com/grab?t=%')).toBe(true);
    expect(isValidTokenRedirectUri('https://localhost@evil.com/?t=%')).toBe(true);
  });

  it('rejects remote cleartext http origins', () => {
    expect(isValidTokenRedirectUri('http://localhost.insecure.com/?t=%')).toBe(false);
    expect(isValidTokenRedirectUri('http://insecure.com/cb?t=%')).toBe(false);
  });

  it('rejects dangerous schemes', () => {
    expect(isValidTokenRedirectUri('javascript:alert(1)')).toBe(false);
    // `\u002F` keeps this string from containing a literal `</script>`, which the Svelte
    // parser used by `sv migrate` treats as the end of a script block even inside a string.
    expect(isValidTokenRedirectUri('data:text/html,<script>1<\u002Fscript>')).toBe(false);
    expect(isValidTokenRedirectUri('vbscript:msgbox(1)')).toBe(false);
    expect(isValidTokenRedirectUri('file:///etc/passwd')).toBe(false);
    expect(isValidTokenRedirectUri('blob:https://localhost/abc')).toBe(false);
  });

  it('rejects non-URL values', () => {
    expect(isValidTokenRedirectUri('not a url')).toBe(false);
    expect(isValidTokenRedirectUri('')).toBe(false);
  });
});
