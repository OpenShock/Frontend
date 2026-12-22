import { bindings, defineConfig } from 'cf/config';

/**
 * Cloudflare Workers configuration (Workers Builds, WORKERS_CI=1).
 *
 * Read by @sveltejs/adapter-cloudflare, which sets the Worker entry and the assets binding itself.
 *
 * https://developers.cloudflare.com/cf/projects/cloudflare-config/
 */
export default defineConfig(() => {
  // Only `master` builds the production Worker.
  // Any other value, including none, builds the dev Worker, so a missing variable never targets production.
  const isProduction = process.env.WORKERS_CI_BRANCH === 'master';

  return {
    worker: {
      // openshock.app is deployed from `master`, openshock.dev from `develop`.
      name: isProduction ? 'openshock-app' : 'openshock-app-dev',
      env: {
        PRIVATE_CLOUDFLARE_CSP_NONCE: bindings.text(
          process.env.PRIVATE_CLOUDFLARE_CSP_NONCE ?? String(isProduction)
        ),
      },
      compatibilityDate: '2026-07-24',
      compatibilityFlags: ['nodejs_compat'],
      // Served only on the custom domains attached in the dashboard.
      // Leaving these out can re-enable the *.workers.dev URLs on a deploy.
      workersDev: false,
      // The dev Worker keeps preview URLs for testing versions.
      previewUrls: !isProduction,
      observability: {
        logs: { enabled: true, headSamplingRate: 1, persist: true, invocationLogs: true },
        traces: { enabled: true, headSamplingRate: 1, persist: true },
      },
    },
  };
});
