import { test as base, expect, type WebSocketRoute } from '@playwright/test';

// Shockers need a hub, which the real test stack can't provide, so the API is mocked here.

const RECORD_SEPARATOR = '\x1e';
const uid = (n: number) => `018f0000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const now = () => new Date().toISOString();
const legacy = (data: unknown) => ({ message: '', data });
const sender = (name: string) => ({
  connectionId: 'other',
  additionalItems: {},
  id: uid(200),
  name,
  image: '',
  customName: null,
});

interface Api {
  failing: string | null;
  /** Name of whoever sent the last shock in the history. */
  lastShockBy: string;
  /** Calls a method on the client, once it's connected. */
  push(target: string, ...args: unknown[]): Promise<void>;
  disconnect(): Promise<void>;
}

const RESPONSES: Record<string, (api: Api) => unknown> = {
  '/1': () =>
    legacy({
      version: '4.0.0',
      commit: 'mock',
      currentTime: now(),
      frontendUrl: 'http://localhost:5173',
      shortLinkUrl: 'http://localhost:5173',
      turnstileSiteKey: null,
      oAuthProviders: [],
      isMailEnabled: true,
      isAvatarUploadEnabled: false,
      isGravatarEnabled: true,
      isUserAuthenticated: true,
    }),
  '/1/users/self': () =>
    legacy({
      id: uid(9),
      name: 'Tester',
      email: 'tester@e2e.openshock.test',
      image: '',
      hasAvatar: false,
      roles: [],
      hasPassword: true,
      rank: 'User',
    }),
  '/1/shockers/own': () =>
    legacy([
      {
        id: uid(100),
        name: 'Bedroom',
        createdOn: now(),
        shockers: [
          {
            id: uid(1),
            name: 'Left',
            rfId: 1,
            model: 'CaiXianlin',
            isPaused: false,
            createdOn: now(),
          },
        ],
      },
    ]),
  '/1/shockers/logs': (api) => ({
    items: [
      {
        id: uid(700),
        hubId: uid(100),
        hubName: 'Bedroom',
        shockerId: uid(1),
        shockerName: 'Left',
        createdOn: new Date(Date.now() - 60_000).toISOString(),
        type: 'Shock',
        controlledBy: { id: uid(200), name: api.lastShockBy, image: '', customName: null },
        intensity: 42,
        duration: 1500,
        liveControl: false,
      },
    ],
    page: 1,
    pageSize: 100,
    totalCount: 1,
  }),
};

const test = base.extend<{ api: Api }>({
  api: async ({ page }, use) => {
    let connected = Promise.withResolvers<WebSocketRoute>();
    const api: Api = {
      failing: null,
      lastShockBy: 'Alex',
      push: async (target, ...args) =>
        (await connected.promise).send(
          JSON.stringify({ type: 1, target, arguments: args }) + RECORD_SEPARATOR
        ),
      disconnect: async () => {
        const socket = await connected.promise;
        connected = Promise.withResolvers();
        await socket.close();
      },
    };
    await page.routeWebSocket(/\/1\/hubs\/user/, (route) => {
      route.onMessage((raw) => {
        if (!String(raw).includes('"protocol"')) return;
        route.send('{}' + RECORD_SEPARATOR);
        connected.resolve(route);
        void api.push('Welcome', 'connection');
      });
    });
    await page.route(
      (url) => /^\/[12](\/|$)/.test(url.pathname),
      (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === api.failing) {
          return route.fulfill({ status: 500, json: { title: 'Mocked', status: 500 } });
        }
        return route.fulfill({ json: RESPONSES[path]?.(api) ?? legacy([]) });
      }
    );
    await use(api);
  },
});

test.describe('home page', () => {
  test.beforeEach(async ({ page, api }) => {
    void api;
    await page.goto('/home');
  });

  test('shows who is in control while a command runs, then the last shock', async ({
    page,
    api,
  }) => {
    await expect(page.getByText('Last shock')).toBeVisible();
    await expect(page.getByText('Alex', { exact: true })).toBeVisible();
    await expect(page.getByText('42%')).toBeVisible();

    const log = { shocker: { id: uid(1), name: 'Left' }, type: 2, intensity: 65, duration: 3000 };
    await api.push('Log', sender('Sam'), [{ ...log, executedAt: now() }]);
    await expect(page.getByText('Controlling you now')).toBeVisible();
    await expect(page.getByText('Sam', { exact: true })).toBeVisible();
    await expect(page.getByText('65%')).toBeVisible();

    // A vibration isn't a shock, so the earlier one is shown again afterwards.
    await expect(page.getByText('Last shock')).toBeVisible();
    await expect(page.getByText('42%')).toBeVisible();
  });

  test('shows live control until its log arrives', async ({ page, api }, testInfo) => {
    await expect(page.getByText('Last shock')).toBeVisible();

    const startedAt = now();
    const shocker = { id: uid(1), name: 'Left' };
    await api.push('LiveControlActive', sender('Sam'), [
      { shocker, type: 1, intensity: 30, startedAt },
    ]);
    await expect(page.getByText('Controlling you now')).toBeVisible();
    await expect(page.getByText('30%')).toBeVisible();
    await expect(page.getByText('Shock · Live')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('live.png') });

    // Longer than any timeout here, so only the log itself can end the row.
    const log = { shocker, type: 1, intensity: 25, duration: 60_000, liveControl: true };
    await api.push('Log', sender('Sam'), [{ ...log, executedAt: startedAt }]);
    await expect(page.getByText('Last shock')).toBeVisible();
    await expect(page.getByText('25%')).toBeVisible();
  });
});

test('shocks missed while disconnected show up after reconnecting', async ({ page, api }) => {
  await page.goto('/home');
  await expect(page.getByText('Alex', { exact: true })).toBeVisible();
  api.lastShockBy = 'Kim';
  await api.disconnect();
  await expect(page.getByText('Kim', { exact: true })).toBeVisible();
});

test('a failed load of the control activity can be retried', async ({ page, api }) => {
  api.failing = '/1/shockers/logs';
  await page.goto('/home');
  await expect(page.getByText("The activity couldn't be loaded.")).toBeVisible();
  api.failing = null;
  await page.getByRole('button', { name: /try again/i }).click();
  await expect(page.getByText('42%')).toBeVisible();
});

test('the logs show live control while it runs, then its log', async ({ page, api }, testInfo) => {
  await page.goto('/shockers/logs');
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Alex');

  const startedAt = now();
  const shocker = { id: uid(1), name: 'Left' };
  const live = { shocker, type: 1, intensity: 30, startedAt };
  await api.push('LiveControlActive', sender('Sam'), [live]);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Bedroom');
  await expect(rows.first()).toContainText('Sam');
  await expect(rows.first().getByText('30', { exact: true })).toBeVisible();

  // An update must not restart the animation of the dot.
  const dot = await rows.first().locator('.dot').elementHandle();
  await api.push('LiveControlActive', sender('Sam'), [{ ...live, intensity: 55 }]);
  await expect(rows.first().getByText('55', { exact: true })).toBeVisible();
  await expect(rows.first().getByText('Live', { exact: true })).toBeVisible();
  await expect(rows).toHaveCount(2);
  expect(await dot?.evaluate((element) => element.isConnected)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('logs-live.png') });

  const log = { shocker, type: 1, intensity: 42, duration: 60_000, liveControl: true };
  await api.push('Log', sender('Sam'), [{ ...log, executedAt: startedAt }]);
  await expect(rows.first().getByText('42', { exact: true })).toBeVisible();
  await expect(rows.first().getByText('Live', { exact: true })).toHaveCount(0);
  await expect(rows).toHaveCount(2);
});
