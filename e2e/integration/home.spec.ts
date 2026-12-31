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

const RESPONSES: Record<string, () => unknown> = {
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
  '/1/shockers/logs': () => ({
    items: [
      {
        id: uid(700),
        hubId: uid(100),
        hubName: 'Bedroom',
        shockerId: uid(1),
        shockerName: 'Left',
        createdOn: new Date(Date.now() - 60_000).toISOString(),
        type: 'Shock',
        controlledBy: { id: uid(200), name: 'Alex', image: '', customName: null },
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

interface Api {
  failing: string | null;
  push(target: string, ...args: unknown[]): void;
}

const test = base.extend<{ api: Api }>({
  api: async ({ page }, use) => {
    let socket: WebSocketRoute | undefined;
    const api: Api = {
      failing: null,
      push: (target, ...args) =>
        socket?.send(JSON.stringify({ type: 1, target, arguments: args }) + RECORD_SEPARATOR),
    };
    await page.routeWebSocket(/\/1\/hubs\/user/, (route) => {
      socket = route;
      route.onMessage((raw) => {
        if (!String(raw).includes('"protocol"')) return;
        route.send('{}' + RECORD_SEPARATOR);
        api.push('Welcome', 'connection');
      });
    });
    await page.route(
      (url) => /^\/[12](\/|$)/.test(url.pathname),
      (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === api.failing) {
          return route.fulfill({ status: 500, json: { title: 'Mocked', status: 500 } });
        }
        return route.fulfill({ json: RESPONSES[path]?.() ?? legacy([]) });
      }
    );
    await use(api);
  },
});

test.describe('control activity', () => {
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
    api.push('Log', sender('Sam'), [{ ...log, executedAt: now() }]);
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
    api.push('LiveControlActive', sender('Sam'), [{ shocker, type: 1, intensity: 30, startedAt }]);
    await expect(page.getByText('Controlling you now')).toBeVisible();
    await expect(page.getByText('30%')).toBeVisible();
    await expect(page.getByText('Shock · Live')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('live.png') });

    const log = { shocker, type: 1, intensity: 25, duration: 900, liveControl: true };
    api.push('Log', sender('Sam'), [{ ...log, executedAt: startedAt }]);
    await expect(page.getByText('Last shock')).toBeVisible();
    await expect(page.getByText('25%')).toBeVisible();
  });
});

test('a failed load of the control activity can be retried', async ({ page, api }) => {
  api.failing = '/1/shockers/logs';
  await page.goto('/home');
  await expect(page.getByText("The activity couldn't be loaded.")).toBeVisible();
  api.failing = null;
  await page.getByRole('button', { name: /try again/i }).click();
  await expect(page.getByText('42%')).toBeVisible();
});
