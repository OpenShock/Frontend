/// <reference types="vitest/config" />
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import adapterCloudflare from '@sveltejs/adapter-cloudflare';
import adapterNode from '@sveltejs/adapter-node';
import { type Config as KitConfig, sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import * as child_process from 'node:child_process';
import { env } from 'node:process';
import license from 'rollup-plugin-license';
import {
  type Plugin,
  type PluginOption,
  type ProxyOptions,
  type UserConfig,
  defineConfig,
  loadEnv,
} from 'vite';
import devtoolsJson from 'vite-plugin-devtools-json';
import mkcert from 'vite-plugin-mkcert';
import corePackage from './packages/svelte-core/package.json' with { type: 'json' };
// The same parser src/env.ts uses, so `yes` / `on` mean the same thing here as in the app.
import { isTruthy as isTruthyEnv } from './packages/svelte-core/src/lib/utils/parse.ts';
import { localDevChecksPlugin } from './vite-plugins/local-dev-checks.ts';

type PublicEnv = ReturnType<typeof loadPublicEnv>;
type KitConfigParam = Parameters<typeof sveltekit>[0];

// CspDirectives itself isn't exported by @sveltejs/kit — derive it from the
// (exported) KitConfig type instead of duplicating its shape here.
type CspDirectives = NonNullable<NonNullable<KitConfig['csp']>['directives']>;

function jsBannerPlugin(banner: string): Plugin {
  // Matches preserved/legal comment markers that OXC's minifier strips when
  // `output.comments.legal === false`: `/*!` starts, plus `@license`,
  // `@preserve`, and `@cc_on` JSDoc annotations.
  const LEGAL_COMMENT_RE = /\/\*!|@(?:license|preserve|cc_on)\b/;
  const modulesWithLegal = new Set<string>();

  return {
    name: 'js-banner',
    enforce: 'post',
    buildStart() {
      modulesWithLegal.clear();
    },
    transform(code, id) {
      if (LEGAL_COMMENT_RE.test(code)) {
        modulesWithLegal.add(id);
      }
      return null;
    },
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        const hasLegal = Object.keys(chunk.modules).some((id) => modulesWithLegal.has(id));
        if (hasLegal) {
          chunk.code = banner + '\n' + chunk.code;
          // The banner adds one generated line — shift the sourcemap mappings down
          // by one to match (a leading ';' is an empty line in the VLQ encoding).
          if (chunk.map) {
            chunk.map.mappings = ';' + chunk.map.mappings;
          }
        }
      }
    },
  };
}

const isTruthy = (value?: string) => value === 'true' || value === '1';

// ---------------------------------------------------------------------------
// SvelteKit configuration (previously svelte.config.js). Passing it to the
// sveltekit() plugin is supported since kit 2.62 and keeps environment
// detection, adapter selection, and the CSP in a single, type-checked file.
// ---------------------------------------------------------------------------

// Determine if we are running on Cloudflare Workers Builds
const isGithubActions = isTruthy(env.GITHUB_ACTIONS);
const isCloudflare = isTruthy(env.WORKERS_CI);
const isDocker = isTruthy(env.DOCKER);

/**
 * PUBLIC_* values for a given Vite mode.
 *
 * This has to key off Vite's own `mode`, because that is what SvelteKit uses to
 * resolve `$env/static/public` — the values the client is actually compiled
 * against. Deriving it from anything else (NODE_ENV, a BUILD_ENV flag, CI
 * detection) lets the CSP below be built from one .env file while the client is
 * built from another; the symptom is the app's own connect-src blocking the API
 * base URL it was compiled to call, because `.env` and `.env.development` point
 * at different hosts.
 */
function loadPublicEnv(mode: string) {
  return { ...env, ...loadEnv(mode, process.cwd(), 'PUBLIC_') };
}

function getGitHash(): string | undefined {
  if (isGithubActions) return env.GITHUB_SHA;
  if (isCloudflare) return env.WORKERS_CI_COMMIT_SHA;
  if (isDocker) return env.GIT_COMMIT_SHA;

  return child_process.execSync('git rev-parse HEAD').toString().trim();
}

function getWsUrlFromHttpUrl(url: string | undefined): string {
  if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
    throw new Error(`Invalid URL [${url}]`);
  }

  return url.replace(/^http/, 'ws');
}

function getOrigin(url: string | undefined): string {
  try {
    return new URL(url ?? '').origin;
  } catch (error) {
    throw new Error(`Invalid URL [${url}]`, { cause: error });
  }
}

/** The origin of an optional URL as a list, empty when the URL is unset or blank. */
function getOptionalOrigin(url: string | undefined): string[] {
  const trimmed = url?.trim();
  return trimmed ? [getOrigin(trimmed)] : [];
}

function getSvelteBasePath(dotenv: PublicEnv): '' | `/${string}` {
  try {
    const url = new URL(dotenv.PUBLIC_SITE_URL ?? '');
    // URL.pathname always starts with '/', which the KitConfig type can't know.
    return url.pathname === '/' ? '' : (url.pathname as `/${string}`);
  } catch (error) {
    throw new Error(`PUBLIC_SITE_URL is not a valid URL: ${dotenv.PUBLIC_SITE_URL}`, {
      cause: error,
    });
  }
}

const commitHash = getGitHash();

/**
 * Whether SvelteKit records server spans. Must agree with the check in
 * src/instrumentation.server.ts, which reads the same two variables.
 */
function serverTracesEnabled(dotenv: PublicEnv): boolean {
  return (
    isTruthyEnv(dotenv.PUBLIC_SIGNOZ_LOGS_ENABLED) &&
    isTruthyEnv(dotenv.PUBLIC_SIGNOZ_SERVER_TRACES_ENABLED)
  );
}

// kit options sit at the top level here — the only layout difference to svelte.config.js.
function buildSveltekitConfig(dotenv: PublicEnv): KitConfigParam {
  return {
    preprocess: vitePreprocess(),
    inspector: true,
    compilerOptions: {
      runes: true,
      // Await expressions in components (script top level, $derived, markup).
      // The flag disappears in Svelte 6, where this becomes the default.
      experimental: {
        async: true,
      },
    },
    // Use the appropriate adapter
    adapter: isCloudflare ? adapterCloudflare() : adapterNode(),
    paths: {
      base: getSvelteBasePath(dotenv),
    },
    csp: {
      // Hashes, not nonces: hooks.server.ts serves some pages from Cloudflare's cache, and a
      // cached page would hand the same nonce to every visitor.
      mode: 'hash',
      // Cast: several sources are runtime strings (PUBLIC_* env), which can't be checked
      // against the HostSource template-literal types at compile time.
      directives: {
        'default-src': ['self'],
        'frame-src': ['https://challenges.cloudflare.com'],
        // Explicit rather than inherited: without it, worker-src would fall back to
        // script-src and pick up the third-party script hosts allowed there.
        'worker-src': ['self'],
        'style-src': ['self', 'unsafe-inline'],
        'img-src': [
          'self',
          // Object URL of the picked file in the avatar crop preview.
          'blob:',
          'https://*.wp.com',
          'https://www.gravatar.com',
          // The API links to the OpenShock icon here for users shown neither an avatar nor a Gravatar.
          'https://openshock.org',
          // Uploaded avatars.
          ...getOptionalOrigin(dotenv.PUBLIC_AVATAR_BASE_URL),
        ],
        'connect-src': [
          'self',
          dotenv.PUBLIC_BACKEND_API_URL,
          getWsUrlFromHttpUrl(dotenv.PUBLIC_BACKEND_API_URL),
          dotenv.PUBLIC_GATEWAY_CSP_WILDCARD,
          getWsUrlFromHttpUrl(dotenv.PUBLIC_GATEWAY_CSP_WILDCARD),
          'https://firmware.openshock.org',
          'https://api.pwnedpasswords.com/range/',
          'https://cloudflareinsights.com',
          // SigNoz / OpenTelemetry log + trace shipping endpoint origins.
          getOrigin(dotenv.PUBLIC_SIGNOZ_LOGS_URL),
          getOrigin(dotenv.PUBLIC_SIGNOZ_TRACES_URL),
        ],
        'script-src': [
          'self',
          'https://challenges.cloudflare.com/turnstile/',
          'https://static.cloudflareinsights.com',
        ],
        'object-src': ['none'],
        'base-uri': ['self'],
        // form-action does NOT fall back to default-src — without it, injected HTML
        // could point a <form> at an attacker origin. The API origin is needed for the
        // OAuth buttons' cross-origin POST; the identity providers are needed because
        // that POST answers with a 302 to them, and Chrome re-checks form-action on
        // every hop of a form submission's redirect chain. Listed unconditionally —
        // a provider the backend doesn't offer is simply never navigated to.
        //
        // These are the browser-facing authorization endpoints of the backend's
        // handlers, not their token/userinfo endpoints (those are server-to-server and
        // never navigated to). X needs both hosts: the handler builds a twitter.com
        // URL, which 301s to x.com inside the same navigation.
        'form-action': [
          'self',
          dotenv.PUBLIC_BACKEND_API_URL,
          'https://discord.com',
          'https://accounts.google.com',
          'https://twitter.com',
          'https://x.com',
        ],
        // Ignored on prerendered pages (meta-tag CSP) — the _headers file's
        // X-Frame-Options covers those on Cloudflare.
        'frame-ancestors': ['none'],
      } as CspDirectives,
    },
    version: {
      name: commitHash,
    },
    // Server-side OpenTelemetry spans for handle/load/form actions, collected by
    // src/instrumentation.server.ts. Opt-in, see PUBLIC_SIGNOZ_SERVER_TRACES_ENABLED in src/env.ts.
    tracing: { server: serverTracesEnabled(dotenv) },
  };
}

interface LocalServer {
  /** Vite `server` config (host/port + dev niceties). */
  config: {
    forwardConsole: boolean;
    host: string;
    port: number;
    fs: { allow: string[] };
    proxy: Record<string, ProxyOptions>;
  };
  /**
   * FQDN that needs a hosts redirect and a privileged-port bind before serving,
   * or null for plain `localhost` (no redirect/bind checks required).
   */
  fqdn: string | null;
}

// Pure: only computes host/port from the already-loaded env. No DNS lookups and
// no socket binds — so it is safe to evaluate during `svelte-kit sync`,
// `svelte-check`, codegen, and builds. The actual server-only side effects live
// in vite-plugins/local-dev-checks.ts.
function resolveServerConfig(
  useLocalRedirect: boolean,
  dotenv: PublicEnv
): LocalServer | undefined {
  if (!useLocalRedirect) return undefined;

  // Vite 8: pipe browser console errors/warnings into the dev terminal so client
  // errors land alongside server logs without context-switching to devtools.
  //
  // `@openshock/svelte-core` is consumed directly from source. pnpm
  // symlinks it into node_modules, but Vite resolves symlinks to their real path
  // (packages/svelte-core/src/...), which falls outside SvelteKit's default
  // fs.allow list. Allow the package dir so its source modules can be served.
  const baseDevConfig = {
    forwardConsole: true,
    fs: { allow: ['./packages/svelte-core'] },
    proxy: {},
  };

  // PUBLIC_SITE_URL was already validated at module load by getSvelteBasePath().
  const domain = new URL(dotenv.PUBLIC_SITE_URL!).hostname;

  if (domain === 'localhost') {
    return { config: { ...baseDevConfig, host: 'localhost', port: 8080 }, fqdn: null };
  }

  const host = domain.startsWith('local.') ? domain : `local.${domain}`;
  return { config: { ...baseDevConfig, host, port: 443 }, fqdn: host };
}

// Integration mode serves plain HTTP on localhost and proxies /1,/2 to the API
// container. No mkcert, no local.<domain> redirect, no privileged :443 bind and
// no self-signed certs to trust — the browser only ever talks to this Vite
// origin, so there is no CORS either. The API's `Secure` / `SameSite=None`
// cookie attributes are stripped on the way back so the browser keeps the
// session cookie over plain HTTP.
function isLoopbackUrl(url: string): boolean {
  const { hostname } = new URL(url);
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function resolveIntegrationServer(): LocalServer {
  const vars = { ...env, ...loadEnv('integration', process.cwd(), ['PUBLIC_', 'VITE_']) };
  const target = vars.VITE_API_PROXY_TARGET ?? 'http://localhost:5001';
  // Playwright probes TEST_FRONTEND_URL for readiness and the browser loads it, so the server has
  // to listen where that URL points or the run waits out the webServer timeout.
  const frontendUrl = new URL(process.env.TEST_FRONTEND_URL ?? 'http://localhost:5173');
  const rewriteOrigin = isTruthy(vars.VITE_API_PROXY_REWRITE_ORIGIN);
  const proxy: Record<string, ProxyOptions> = {
    '^/(1|2)(/.*)?$': {
      target,
      changeOrigin: true,
      // A locally run API (`pnpm dev:local-api`) serves HTTPS with a self-signed dev certificate.
      // Only skip certificate checks for loopback targets, never for a remote API.
      secure: !isLoopbackUrl(target),
      // The SignalR client is WebSockets-only with negotiation skipped, and its hub lives under
      // /1 as well. Without this the upgrade is never forwarded and realtime silently stays down.
      ws: true,
      configure: (proxy) => {
        if (rewriteOrigin) {
          // A locally run API trusts only its configured frontend URL for sign-in. Requests from this
          // dev page are re-labelled as coming from the API's own origin, which it always trusts;
          // requests from any other origin pass through untouched and are still refused.
          const apiOrigin = new URL(target).origin;
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers.origin === frontendUrl.origin) proxyReq.setHeader('origin', apiOrigin);
          });
        }
        proxy.on('proxyRes', (proxyRes) => {
          const setCookie = proxyRes.headers['set-cookie'];
          if (setCookie) {
            proxyRes.headers['set-cookie'] = setCookie.map((cookie) =>
              cookie.replace(/;\s*Secure/gi, '').replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
            );
          }
        });
      },
    },
  };
  return {
    config: {
      forwardConsole: true,
      fs: { allow: ['./packages/svelte-core'] },
      proxy,
      host: frontendUrl.hostname,
      port: Number(frontendUrl.port || 80),
    },
    fqdn: null,
  };
}

export default defineConfig(({ command, mode, isPreview }) => {
  // Resolved here, from Vite's mode, so the CSP in buildSveltekitConfig always
  // agrees with the `$env/static/public` values the client is compiled against.
  const dotenv = loadPublicEnv(mode);

  const isLocalServe = command === 'serve' || isPreview === true;
  const isProduction = mode === 'production' && (isTruthy(env.DOCKER) || isTruthy(env.WORKERS_CI));
  // Vitest resolves this config with command 'serve', unit tests must never trigger mkcert or the hosts/port checks.
  const isTest = mode === 'test' || isTruthy(env.VITEST);
  const isIntegration = mode === 'integration';

  // mkcert + local.{PUBLIC_SITE_URL} hosts redirect + privileged :443 bind are
  // only for real local dev against a FQDN. Integration mode serves plain HTTP
  // and proxies the API instead (resolveIntegrationServer), so it opts out.
  const useLocalRedirect =
    isLocalServe && !isProduction && !isTest && !isTruthy(env.CI) && !isIntegration;

  const server = isIntegration
    ? resolveIntegrationServer()
    : resolveServerConfig(useLocalRedirect, dotenv);

  return {
    // The linked core package must use the app's instances of its peers.
    resolve: { dedupe: Object.keys(corePackage.peerDependencies) },
    build: {
      rolldownOptions: {
        output: {
          comments: { legal: false },
        },
        optimization: {
          inlineConst: { pass: 2 },
        },
        treeshake:
          mode === 'production'
            ? { manualPureFunctions: ['console.log', 'console.debug', 'console.trace'] }
            : undefined,
      },
    },
    plugins: [
      // Not in integration mode: it serves plain HTTP on localhost (see
      // resolveIntegrationServer), and mkcert would both download a binary in CI and flip the
      // dev server to HTTPS, which the Playwright webServer URL does not expect.
      server && !isIntegration ? mkcert() : undefined,
      server?.fqdn ? localDevChecksPlugin(server.fqdn, server.config.port) : undefined,
      jsBannerPlugin('/*! For licenses information, see LICENSES.txt */'),
      tailwindcss(),
      sveltekit(buildSveltekitConfig(dotenv)),
      // Options live in project.inlang/paraglide.config.ts, shared with the `paraglide-js` CLI.
      paraglideVitePlugin({ project: './project.inlang' }),
      // svelte-core's own catalog, so its messages recompile in dev and build too. `outdir` is
      // explicit because the plugin resolves the config file's relative outdir against this root.
      paraglideVitePlugin({
        project: './packages/svelte-core/project.inlang',
        outdir: './packages/svelte-core/src/lib/paraglide',
      }),
      devtoolsJson(),
      license({
        thirdParty: {
          includePrivate: true,
          includeSelf: true,
          multipleVersions: true,
          output: {
            file: './.svelte-kit/output/client/LICENSES.txt', // TODO: This seems like a hack, check if theres a better way...
          },
        },
      }) as PluginOption, // TODO: Figure out why typescript thinks this is incompatible ("as PluginOption" is mandatory for svelte check to succeed)
    ],
    server: server?.config,
    preview: server ? { port: server.config.port } : undefined,
    test: {
      // A test that runs no assertions fails instead of silently passing.
      expect: { requireAssertions: true },
      projects: [
        {
          extends: true,
          test: {
            name: 'unit',
            environment: 'node',
            include: ['src/**/*.{test,spec}.{js,ts}'],
            exclude: ['src/**/*.{test,spec}.{component,svelte}.{js,ts}'],
          },
        },
        {
          extends: true,
          // Resolve Svelte to its browser (client) build so that `mount` and
          // other client-only APIs are available in the jsdom test environment.
          resolve: { conditions: ['browser', 'module', 'svelte', 'development', 'production'] },
          test: {
            name: 'components',
            environment: 'jsdom',
            include: ['src/**/*.{test,spec}.{component,svelte}.{js,ts}'],
            setupFiles: ['./vitest.setup.ts'],
          },
        },
      ],
    },
  } satisfies UserConfig;
});
