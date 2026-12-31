import type { Page, WebSocketRoute } from '@playwright/test';

/**
 * A scripted backend for tests that need hubs and shockers, which the real test stack can't provide
 * without a device. It covers what the dashboards need, including how the server treats commands: one
 * paused shocker gets the whole batch refused.
 */

const RECORD_SEPARATOR = '\x1e';
const now = () => new Date().toISOString();

export const uid = (n: number) => `018f0000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export interface SentControl {
  id: string;
  type: number;
  intensity: number;
  duration: number;
}

function shocker(n: number, name: string) {
  return {
    id: uid(n),
    name,
    rfId: n,
    model: 'CaiXianlin',
    isPaused: false,
    createdOn: now(),
    permissions: { shock: true, vibrate: true, sound: true, live: true },
    limits: { intensity: null as number | null, duration: null as number | null },
  };
}

export interface MockDashboard {
  id: string;
  name: string;
  layout: string;
  createdAt: string;
  updatedAt: string;
}

/** Hub 100 (shockers 1 and 2) and hub 101 (shocker 3, offline) are ours, hub 102 (4) is Alex's. */
export class MockApi {
  own = [
    {
      id: uid(100),
      name: 'Bedroom',
      createdOn: now(),
      shockers: [shocker(1, 'Left'), shocker(2, 'Right')],
    },
    { id: uid(101), name: 'Desk', createdOn: now(), shockers: [shocker(3, 'Solo')] },
  ];
  shared = [
    {
      id: uid(200),
      name: 'Alex',
      image: '',
      devices: [{ id: uid(102), name: 'Alex hub', shockers: [shocker(4, 'Collar')] }],
    },
  ];
  dashboards: MockDashboard[] = [];
  /** Requests whose path contains one of these fail with a 500. */
  failing: string[] = [];
  /** How long pausing and saving a dashboard take, in milliseconds. */
  pauseDelay = 0;
  saveDelay = 0;
  connects = true;

  /** Every command message, in order. */
  messages: { refused: boolean; controls: SentControl[] }[] = [];
  /** Commands and pauses, in the order they arrived. */
  events: string[] = [];
  frames: { Shocker: string; Intensity: number; Type: string }[] = [];

  #socket: WebSocketRoute | undefined;

  constructor(private readonly page: Page) {}

  get shockers() {
    return [...this.own, ...this.shared[0].devices].flatMap((hub) => hub.shockers);
  }

  #dashboardCount = 0;
  #nextDashboardId() {
    return uid(500 + this.#dashboardCount++);
  }

  addDashboard(name: string, widgets: object[]) {
    const id = this.#nextDashboardId();
    const layout = JSON.stringify({ version: 1, widgets });
    this.dashboards.push({ id, name, layout, createdAt: now(), updatedAt: now() });
    return id;
  }

  savedWidgets(index = 0) {
    return JSON.parse(this.dashboards[index].layout).widgets;
  }

  /** Calls a method on the client, like the server does through SignalR. */
  push(target: string, ...args: unknown[]) {
    this.#socket?.send(JSON.stringify({ type: 1, target, arguments: args }) + RECORD_SEPARATOR);
  }

  async install() {
    await this.page.routeWebSocket(/\/1\/hubs\/user/, (socket) => this.#onHubSocket(socket));
    await this.page.routeWebSocket(/\/1\/ws\/live\//, (socket) => {
      socket.onMessage((raw) => {
        const message = JSON.parse(String(raw));
        if (message.RequestType === 'Frame') this.frames.push(message.Data);
      });
    });
    await this.page.route(
      (url) => /^\/[12](\/|$)/.test(url.pathname),
      async (route) => {
        const request = route.request();
        const headers = {
          'access-control-allow-origin': (await request.headerValue('origin')) ?? '*',
          'access-control-allow-credentials': 'true',
          'access-control-allow-headers': 'content-type',
          'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE',
        };
        const path = new URL(request.url()).pathname;
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (this.failing.some((part) => path.includes(part))) {
          return route.fulfill({ status: 500, headers, json: { title: 'Mocked', status: 500 } });
        }
        const delay = path.endsWith('/pause')
          ? this.pauseDelay
          : request.method() === 'GET'
            ? 0
            : this.saveDelay;
        if (delay) await new Promise((done) => setTimeout(done, delay));
        const json = this.#respond(path, request.method(), () => request.postDataJSON());
        return route.fulfill({ headers, json });
      }
    );
  }

  #onHubSocket(socket: WebSocketRoute) {
    if (!this.connects) {
      void socket.close();
      return;
    }
    this.#socket = socket;
    socket.onMessage((raw) => {
      for (const part of String(raw).split(RECORD_SEPARATOR).filter(Boolean)) {
        const message = JSON.parse(part);
        if (message.protocol) {
          socket.send('{}' + RECORD_SEPARATOR);
          this.push('Welcome', 'connection');
          this.push(
            'DeviceStatus',
            [100, 101, 102].map((n) => ({
              device: uid(n),
              online: n !== 101,
              firmwareVersion: '1.0.0',
            }))
          );
        } else if (message.target === 'ControlV2') {
          this.#onControl(message.arguments[0]);
          if (message.invocationId) {
            const result = { type: 3, invocationId: message.invocationId, result: null };
            socket.send(JSON.stringify(result) + RECORD_SEPARATOR);
          }
        }
      }
    });
  }

  #onControl(controls: SentControl[]) {
    const byId = new Map(this.shockers.map((s) => [s.id, s]));
    const refused = controls.some((c) => byId.get(c.id)?.isPaused);
    this.messages.push({ refused, controls });
    this.events.push(controls[0].type === 0 ? 'stop' : 'control');
    if (refused) return;
    const sender = {
      connectionId: 'connection',
      additionalItems: {},
      id: uid(9),
      name: 'Tester',
      image: '',
      customName: null,
    };
    const logs = controls.map((c) => ({
      shocker: { id: c.id, name: byId.get(c.id)?.name ?? '' },
      type: c.type,
      intensity: c.intensity,
      duration: c.duration,
      executedAt: now(),
    }));
    this.push('Log', sender, logs);
  }

  /** Reports live control by someone else, as the server does every second while it lasts. */
  pushLiveActivity(n: number, intensity: number) {
    const sender = {
      connectionId: 'x',
      additionalItems: {},
      id: uid(200),
      name: 'Alex',
      image: '',
    };
    const name = this.shockers.find((s) => s.id === uid(n))!.name;
    this.push('LiveControlActive', { ...sender, customName: null }, [
      { shocker: { id: uid(n), name }, type: 2, intensity, startedAt: now() },
    ]);
  }

  #respond(path: string, method: string, body: () => Record<string, unknown>): unknown {
    const legacy = (data: unknown) => ({ message: '', data });
    if (path === '/1') {
      return legacy({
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
      });
    }
    if (path === '/1/users/self') {
      return legacy({
        id: uid(9),
        name: 'Tester',
        email: 'tester@e2e.openshock.test',
        image: '',
        hasAvatar: false,
        roles: [],
        hasPassword: true,
        rank: 'User',
      });
    }
    if (path === '/1/shockers/own') return legacy(this.own);
    if (path === '/1/shockers/shared') return legacy(this.shared);
    if (path === '/1/shockers/logs') {
      const log = {
        id: uid(700),
        hubId: uid(100),
        hubName: 'Bedroom',
        shockerId: uid(1),
        shockerName: 'Left',
        // Long over, or it would count as still running.
        createdOn: new Date(Date.now() - 60_000).toISOString(),
        type: 'Shock',
        controlledBy: { id: uid(200), name: 'Alex', image: '', customName: null },
        intensity: 42,
        duration: 1500,
        liveControl: false,
      };
      return { items: [log], page: 1, pageSize: 25, totalCount: 1 };
    }
    if (path === '/1/users/self/control-stats') {
      const row = (count: number) => ({
        type: 'Vibrate',
        live: false,
        count,
        durationMs: count * 1000,
        averageIntensity: 30,
        maxIntensity: 50,
      });
      const shockers = [1, 2, 3].map((n) => ({
        shockerId: uid(n),
        shockerName: `S${n}`,
        stats: [row(n * 100)],
      }));
      return {
        received: { totals: [row(600)], shockers, controllers: [], days: [] },
        given: { totals: [], owners: [] },
      };
    }
    if (path.endsWith('/pause')) {
      this.events.push('pause');
      const target = this.shockers.find((s) => path.includes(s.id))!;
      target.isPaused = body().pause as boolean;
      return legacy(target.isPaused);
    }
    if (/^\/2\/devices\/.*lcg/i.test(path)) {
      return { host: 'gateway.test', port: 443, pathPrefix: '', country: 'DE' };
    }
    if (path.startsWith('/1/dashboards')) {
      if (method === 'GET') return this.dashboards;
      const id = path.split('/')[3];
      if (method === 'DELETE') {
        this.dashboards = this.dashboards.filter((d) => d.id !== id);
        return null;
      }
      const { name, layout } = body() as { name: string; layout: string };
      if (method === 'POST') {
        const created = this.#nextDashboardId();
        this.dashboards.push({
          id: created,
          name,
          layout,
          createdAt: now(),
          updatedAt: now(),
        });
        return this.dashboards.at(-1);
      }
      const existing = this.dashboards.find((d) => d.id === id)!;
      Object.assign(existing, { name, layout, updatedAt: now() });
      return existing;
    }
    return legacy([]);
  }
}
