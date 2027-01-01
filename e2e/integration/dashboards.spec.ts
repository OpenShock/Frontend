import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { MockApi, uid } from './lib/mock-api';

const test = base.extend<{ api: MockApi }>({
  api: async ({ page }, use) => {
    const api = new MockApi(page);
    await api.install();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await use(api);
    expect(errors).toEqual([]);
  },
});

const block = (id: string, source: object, x: number, extra: object = {}) => ({
  id,
  title: id,
  source,
  mode: 'combined',
  x,
  y: 0,
  w: 4,
  h: 9,
  ...extra,
});
const group = (...n: number[]) => ({ kind: 'group', shockerIds: n.map(uid) });
const single = (n: number) => ({ kind: 'shocker', shockerId: uid(n) });
const ALL_GROUP = block('Everyone', group(1, 2, 3, 4, 77), 0);

test.describe('loading', () => {
  test('a failed list is an error, not an empty state', async ({ page, api }) => {
    api.addDashboard('Main', [ALL_GROUP]);
    api.failing = ['/dashboards'];
    await page.goto('/dashboards');
    await expect(page.getByText("Your dashboards couldn't be loaded.")).toBeVisible();
    await expect(page.getByText('No dashboards yet')).toHaveCount(0);
    api.failing = [];
    await page.getByRole('button', { name: /try again/i }).click();
    await expect(page.getByText(/of 4 ready/)).toBeVisible();
  });

  test("blocks aren't called deleted when hubs failed to load", async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    api.failing = ['/shockers/own'];
    await page.goto('/dashboards');
    await expect(page.getByText("The shockers for this block couldn't be loaded.")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeDisabled();
    api.failing = [];
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Vibrate' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('control', () => {
  test('a combined block sends to what is ready and shows the rest', async ({ page, api }) => {
    api.addDashboard('Main', [ALL_GROUP]);
    await page.goto('/dashboards');
    await expect(page.getByText(/3 of 4 ready/)).toHaveAttribute('title', /1 offline/);
    await expect(page.getByText('No longer available in this group: 1')).toBeVisible();
    await page.locator('input[type=number]').nth(0).fill('60');
    await page.getByRole('button', { name: 'Vibrate' }).click();
    await expect.poll(() => api.messages.length).toBe(1);
    expect(api.messages[0].controls.map((c) => [c.id, c.intensity])).toEqual(
      [1, 2, 4].map((n) => [uid(n), 60])
    );
    // Remembered for the next visit.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('openshock:dashboard-controls')))
      .toContain('60');
    await page.reload();
    await expect(page.locator('input[type=number]').nth(0)).toHaveValue('60');
  });

  test('a block that is just too short grows instead of scrolling', async ({ page, api }) => {
    const main = [
      block('Short', group(1, 2), 0, { h: 5 }),
      block('Tiny', group(1, 2), 4, { h: 3 }),
      block('Cards', group(1, 2), 0, { mode: 'both', y: 9, w: 6, h: 10 }),
    ];
    api.addDashboard('Main', main);
    await page.goto('/dashboards');
    const overflow = (id: string) =>
      page
        .locator(`[data-widget-id="${id}"] .overflow-auto`)
        .evaluate((el) => el.scrollHeight - el.clientHeight);
    await expect.poll(() => overflow('Short')).toBe(0);
    await expect.poll(() => overflow('Cards')).toBe(0);
    expect(await overflow('Tiny')).toBeGreaterThan(50);
    // Going live must not change the size either.
    const live = page.getByRole('button', { name: 'Live control' });
    await live.first().click();
    await expect(page.getByRole('slider', { name: /live/i }).first()).toBeVisible();
    expect(await overflow('Short')).toBe(0);
  });

  test("stop all reaches everyone even if one can't be stopped", async ({ page, api }) => {
    api.addDashboard('Main', [ALL_GROUP]);
    await page.goto('/dashboards');
    await page.locator('input[type=number]').nth(1).fill('20');
    await page.getByRole('button', { name: 'Vibrate' }).click();
    await expect(page.getByRole('button', { name: 'Vibrate' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    // Paused by its owner, without us having heard of it yet.
    api.shared[0].devices[0].shockers[0].isPaused = true;
    api.messages.length = 0;
    await page.getByRole('button', { name: 'Stop all' }).click();
    await expect.poll(() => api.messages.length).toBe(4);
    expect(api.messages.filter((x) => x.refused)).toHaveLength(1);
    const stopped = api.messages.flatMap((x) => x.controls.map((c) => [c.type, c.id]));
    expect(stopped.sort()).toEqual([1, 2, 3, 4].map((n) => [0, uid(n)]));
    await expect(page.locator('button[aria-pressed=true]')).toHaveCount(0);
    api.push('DeviceUpdate', uid(102), 2);
    await expect(page.getByText(/2 of 4 ready/)).toBeVisible();
  });

  test('pausing a running shocker stops it first', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    await page.goto('/dashboards');
    await page.locator('input[type=number]').nth(1).fill('20');
    await page.getByRole('button', { name: 'Vibrate' }).click();
    await expect.poll(() => api.events).toEqual(['control']);
    // The activity report that tells the card something is running.
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Pause shocker' }).click();
    await expect.poll(() => api.events).toEqual(['control', 'stop', 'pause']);
  });

  test('pausing ends live control, and one pause at a time is allowed', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0), block('Two', single(1), 4)]);
    await page.goto('/dashboards');
    const live = page.locator('[data-widget-id="One"] button[aria-pressed]').first();
    await page.locator('[data-widget-id="One"]').getByRole('button', { name: /live/i }).click();
    const sliders = page.getByRole('slider', { name: /live/i });
    await expect(sliders).toHaveCount(2);
    await expect(live).toBeVisible();
    const pauses = page.getByRole('button', { name: 'Pause shocker' });
    await expect(pauses).toHaveCount(2);
    api.pauseDelay = 500;
    await pauses.first().click();
    await expect(page.locator('button[aria-busy=true]')).toHaveCount(2);
    await expect(page.locator('button[aria-busy=true]').nth(1)).toBeDisabled();
    await expect(sliders).toHaveCount(0);
    await expect.poll(() => api.events).toEqual(['pause']);
  });

  test('a held live slider that goes away is let go of', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: /live/i }).click();
    const slider = page.getByRole('slider', { name: /live/i });
    const box = (await slider.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(() => api.frames.at(-1)?.Intensity).toBeGreaterThan(20);
    // Below the breakpoint, the blocks are built anew for the single column.
    await page.setViewportSize({ width: 390, height: 800 });
    await expect.poll(() => api.frames.at(-1)?.Intensity).toBe(0);
    const sent = api.frames.length;
    await page.waitForTimeout(400);
    expect(api.frames).toHaveLength(sent);
  });

  test('a running shocker that leaves its block is stopped', async ({ page, api }) => {
    api.addDashboard('Main', [block('G', group(1, 2), 0)]);
    await page.goto('/dashboards');
    await page.locator('input[type=number]').nth(1).fill('20');
    await page.getByRole('button', { name: 'Vibrate' }).click();
    await expect.poll(() => api.messages.length).toBe(1);
    await page.getByRole('button', { name: 'Edit layout' }).click();
    await page.locator('[data-widget-id="G"]').click();
    const panel = page.getByRole('complementary', { name: /block/ });
    await panel.getByRole('radio', { name: 'Shocker', exact: true }).click();
    await panel.getByRole('combobox').click();
    await page.getByRole('option', { name: /Right/ }).click();
    await expect
      .poll(() => api.messages.slice(1).map((x) => x.controls.map((c) => [c.type, c.id])))
      .toEqual([[[0, uid(1)]]]);
  });

  test('a command shows as running only as long as the limits allow', async ({ page, api }) => {
    for (const s of api.own[0].shockers) s.limits.duration = 1000;
    api.addDashboard('Main', [block('G', group(1, 2), 0)]);
    await page.goto('/dashboards');
    await page.locator('input[type=number]').nth(1).fill('20');
    const vibrate = page.getByRole('button', { name: 'Vibrate' });
    await vibrate.click();
    await expect(vibrate).toHaveAttribute('aria-pressed', 'true');
    await expect(vibrate).toHaveAttribute('aria-pressed', 'false', { timeout: 3000 });
  });

  test('controls are disabled without a connection', async ({ page, api }) => {
    api.connects = false;
    api.addDashboard('Main', [ALL_GROUP]);
    await page.goto('/dashboards');
    await expect(page.getByText('Not connected to the server.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Vibrate' })).toBeDisabled();
  });

  test('presets send their fixed values and stop when pressed again', async ({ page, api }) => {
    api.own[0].shockers[1].limits.intensity = 20;
    const presets = [{ name: 'Nudge', type: 'Shock', intensity: 35, duration: 20 }];
    api.addDashboard('Main', [block('P', group(1, 2), 0, { view: 'presets', presets })]);
    await page.goto('/dashboards');
    const nudge = page.getByRole('button', { name: /Nudge/ });
    await expect(nudge).toContainText('Shock 35% · 20s');
    await nudge.click();
    await expect.poll(() => api.messages.length).toBe(1);
    expect(api.messages[0].controls).toMatchObject([
      { id: uid(1), type: 1, intensity: 35, duration: 20000 },
      { id: uid(2), type: 1, intensity: 20, duration: 20000 },
    ]);
    await nudge.click();
    await expect.poll(() => api.messages.slice(1).map((x) => x.controls[0].type)).toEqual([0, 0]);
  });

  test('live control drives the group within each limit', async ({ page, api }) => {
    api.own[0].shockers[1].limits.intensity = 30;
    api.addDashboard('Main', [block('G', group(1, 2, 3), 0, { h: 10 })]);
    await page.goto('/dashboards');
    const toggle = page.getByRole('button', { name: 'Live control' });
    await toggle.click();
    const slider = page.getByRole('slider', { name: /live/i });
    const box = (await slider.boundingBox())!;
    await page.waitForTimeout(300);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(() => new Set(api.frames.map((f) => f.Shocker)).size).toBe(2);
    const peak = (n: number) =>
      Math.max(...api.frames.filter((f) => f.Shocker === uid(n)).map((f) => f.Intensity));
    await expect.poll(() => peak(1)).toBeGreaterThanOrEqual(48);
    expect(peak(2)).toBe(30);
    await page.mouse.up();
    await expect
      .poll(() => [1, 2].map((n) => api.frames.findLast((f) => f.Shocker === uid(n))?.Intensity))
      .toEqual([0, 0]);
    const sent = api.frames.length;
    await page.waitForTimeout(400);
    expect(api.frames).toHaveLength(sent);
    await page.getByRole('button', { name: 'Stop all' }).click();
    await expect(slider).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('activity blocks', () => {
  test('show logs and stats of the chosen shockers', async ({ page, api }) => {
    api.addDashboard('Main', [
      block('L', { kind: 'own' }, 0, { view: 'logs' }),
      block('S', group(1, 2), 4, { view: 'stats' }),
      block('X', single(4), 8, { view: 'logs' }),
    ]);
    await page.goto('/dashboards');
    await expect(page.getByText('42% · 1.5s')).toBeVisible();
    await expect(page.getByText('Left · Alex')).toBeVisible();
    await expect(page.getByText('300', { exact: true })).toBeVisible();
    await expect(page.getByText(/only available for your own shockers/)).toBeVisible();
    // Nothing here can be controlled.
    await expect(page.getByRole('button', { name: 'Stop all' })).toHaveCount(0);
  });

  test("stats of another range aren't shown while the new ones load", async ({ page, api }) => {
    api.addDashboard('Main', [block('S', group(1, 2), 0, { view: 'stats' })]);
    await page.goto('/dashboards');
    const total = page.getByText('300', { exact: true });
    await expect(total).toBeVisible();
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route('**/control-stats*', async (route) => {
      if (route.request().method() !== 'OPTIONS') await held;
      await route.fallback();
    });
    await page.getByRole('button', { name: '7 days' }).click();
    await expect(total).toHaveCount(0);
    release();
    await expect(total).toBeVisible();
  });
});

test.describe('activity block', () => {
  test('shows the last shock, and who is in control of its shockers', async ({ page, api }) => {
    api.addDashboard('Main', [block('A', single(1), 0, { view: 'activity', h: 3 })]);
    await page.goto('/dashboards');
    const activity = page.locator('[data-widget-id="A"]');
    await expect(activity.getByText('Last shock')).toBeVisible();
    await expect(activity.getByText('42%')).toBeVisible();
    api.pushLiveActivity(2, 77);
    api.pushLiveActivity(1, 33);
    await expect(activity.getByText('Controlling you now')).toBeVisible();
    await expect(activity.getByText('33%')).toBeVisible();
    await expect(activity.getByText('77%')).toHaveCount(0);
    // Without further reports it has ended.
    await expect(activity.getByText('Last shock')).toBeVisible();
  });
});

test.describe('editing', () => {
  test('nothing can be changed while saving', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    await page.getByRole('button', { name: 'Duplicate block' }).click();
    api.saveDelay = 800;
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('div[inert]:has([data-dashboard-scroll])')).toHaveCount(1);
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-widget-id]')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible();
    expect(api.savedWidgets()).toHaveLength(2);
  });

  test('creates a starter dashboard for the first hub', async ({ page, api }) => {
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Create a dashboard' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('checkbox', { name: /Bedroom/ })).toBeChecked();
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByRole('button', { name: 'Stop all' })).toBeVisible();
    const widgets: { view: string; source: object }[] = api.savedWidgets();
    expect(widgets.map((w) => w.view)).toEqual(['control', 'activity', 'presets', 'stats', 'logs']);
    for (const w of widgets) expect(w.source).toEqual({ kind: 'hub', hubId: uid(100) });
  });

  test('adds a presets block from the side panel', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    const panel = page.getByRole('complementary', { name: /block/ });
    await panel.getByRole('button', { name: 'Presets' }).click();
    await expect(page.locator('[data-widget-id]')).toHaveCount(2);
    const intensity = panel.getByRole('spinbutton', { name: 'Intensity' });
    await intensity.fill('500');
    await intensity.blur();
    await expect(intensity).toHaveValue('100');
    await intensity.fill('15');
    await panel.getByRole('spinbutton', { name: 'Duration' }).fill('2.5');
    await panel.getByRole('button', { name: 'Add preset' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible();
    await expect(panel).toHaveCount(0);
    const preset = { name: null, type: 'Vibrate', intensity: 15, duration: 2.5 };
    // Placed next to the existing block, not below it.
    expect(api.savedWidgets()[1]).toMatchObject({
      source: { kind: 'own' },
      view: 'presets',
      presets: [preset, preset],
      x: 4,
      y: 0,
    });
  });

  test('the side panel stays open and follows the selected block', async ({ page, api }) => {
    api.addDashboard('Main', [
      block('One', group(1, 2, 77), 0),
      block('Two', single(2), 4, { h: 30 }),
    ]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    const panel = page.getByRole('complementary', { name: /block/ });
    const title = panel.getByRole('textbox', { name: /title/i });
    const save = page.getByRole('button', { name: 'Save' });
    const box = async () => (await panel.boundingBox())!;
    const before = await box();
    expect(before.x + before.width).toBe(page.viewportSize()!.width);

    await page.locator('[data-widget-id="Two"]').click();
    await expect(title).toHaveValue('Two');
    await page.locator('[data-widget-id="One"]').click();
    await expect(title).toHaveValue('One');
    // Only looking at a block changes nothing.
    await expect(save).toBeDisabled();

    // Changes show right away, and typing is a single step to undo.
    await title.press('End');
    await title.pressSequentially(' more');
    await expect(page.getByRole('button', { name: 'Move One more' })).toBeVisible();
    await panel.getByRole('radio', { name: /^Both/ }).click();
    const undo = page.getByRole('button', { name: 'Undo' });
    await undo.click();
    await expect(panel.getByRole('radio', { name: /^All at once/ })).toBeChecked();
    await expect(title).toHaveValue('One more');
    await undo.click();
    await expect(title).toHaveValue('One');
    await expect(undo).toBeDisabled();

    // Until something is picked for a new source, the block stays as it is.
    await panel.getByRole('radio', { name: 'Hub' }).click();
    await expect(save).toBeDisabled();

    // Scrolling the dashboard leaves the panel where it is.
    await page.locator('[data-dashboard-scroll]').evaluate((el) => el.scrollTo(0, 500));
    expect(await box()).toEqual(before);

    await title.fill('Renamed');
    await save.click();
    // The shocker that is gone from the group isn't dropped by an unrelated change.
    await expect
      .poll(() => api.savedWidgets()[0])
      .toMatchObject({ title: 'Renamed', source: group(1, 2, 77) });
  });

  test('without room for the panel, blocks are edited in a drawer', async ({ page, api }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    api.addDashboard('Main', [block('One', group(1, 2), 0)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toHaveCount(0);
    await page.getByRole('button', { name: 'Configure block' }).click();
    await drawer.getByRole('textbox', { name: /title/i }).fill('Renamed');
    await drawer.getByRole('button', { name: 'Close' }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.locator('[data-dashboard-scroll]').getByText('Renamed')).toBeVisible();
    await page.getByRole('button', { name: 'Add block' }).click();
    await drawer.getByRole('button', { name: 'Stats' }).click();
    await expect(drawer.getByRole('radio', { name: 'Stats' })).toBeChecked();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => api.savedWidgets())
      .toMatchObject([{ title: 'Renamed' }, { view: 'stats' }]);
  });

  test('moves blocks with the keyboard, and undoes and redoes', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0), block('Two', single(2), 4)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    const save = page.getByRole('button', { name: 'Save' });
    await page.getByRole('button', { name: 'Move Two' }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(save).toBeDisabled();
    await page.keyboard.press('Control+Shift+z');
    await save.click();
    await expect.poll(() => api.savedWidgets()[1]).toMatchObject({ x: 5, w: 4 });
  });

  test('scrolls while dragging to the edge', async ({ page, api }) => {
    const rows = [0, 1, 2, 3].map((i) => block(`B${i}`, single(1), 0, { y: i * 9 }));
    api.addDashboard('Main', rows);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    const handle = (await page.getByRole('button', { name: 'Move B0' }).boundingBox())!;
    await page.mouse.move(handle.x + 5, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x + 5, page.viewportSize()!.height - 40, { steps: 5 });
    await expect
      .poll(() => page.evaluate(() => document.querySelector('[data-dashboard-scroll]')!.scrollTop))
      .toBeGreaterThan(600);
    await page.mouse.up();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(() => api.savedWidgets().find((w: { id: string }) => w.id === 'B0').y)
      .toBeGreaterThanOrEqual(9);
  });

  test('reorders on a phone without touching the desktop layout', async ({ page, api }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    api.addDashboard('Main', [block('One', single(1), 0), block('Two', single(2), 4)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    await expect(page.getByRole('button', { name: 'Move up' }).first()).toBeDisabled();
    await page.getByRole('button', { name: 'Move down' }).first().click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible();
    expect(JSON.parse(api.dashboards[0].layout).narrowOrder).toEqual(['Two', 'One']);
    expect(api.savedWidgets().map((w: { x: number }) => w.x)).toEqual([0, 4]);
    await expect(page.locator('main h2').first()).toHaveText('Two');
  });

  test('asks before discarding changes', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    await page.getByRole('button', { name: 'Duplicate block' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByRole('button', { name: 'Remove block' })).toHaveCount(2);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible();
    await expect(page.locator('main h2')).toHaveCount(1);
  });

  test('a link to another dashboard ends editing', async ({ page, api }) => {
    api.addDashboard('Main', [block('One', single(1), 0)]);
    api.addDashboard('Other', [block('Two', single(2), 0)]);
    await page.goto(`/dashboards?d=${api.dashboards[0].id}`);
    await page.getByRole('button', { name: 'Edit layout' }).click();
    await page.getByRole('button', { name: 'Duplicate block' }).click();
    await expect(page.locator('[data-widget-id]')).toHaveCount(2);
    page.on('dialog', (dialog) => dialog.accept());
    await page.evaluate((id) => {
      const link = document.createElement('a');
      link.href = `/dashboards?d=${id}`;
      document.body.append(link);
      link.click();
    }, api.dashboards[1].id);
    await expect(page.getByRole('tab', { name: 'Other' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible();
    await expect(page.locator('main h2')).toHaveText(['Two']);
  });
});

test.describe('managing', () => {
  const menu = 'Dashboard actions';

  test('duplicates, reorders and reopens the last one', async ({ page, api }) => {
    api.addDashboard('First', [block('One', single(1), 0)]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: menu }).click();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    const copy = page.getByRole('tab', { name: 'First (copy)' });
    await expect(copy).toHaveAttribute('aria-selected', 'true');
    expect(api.savedWidgets(1)[0].id).not.toBe('One');
    await page.getByRole('button', { name: menu }).click();
    await page.getByRole('menuitem', { name: 'Move tab left' }).click();
    await expect(page.getByRole('tab').first()).toHaveText('First (copy)');
    await page.goto('/dashboards');
    await expect(copy).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab').first()).toHaveText('First (copy)');
  });

  test('exports a dashboard that can be imported again', async ({ page, api }) => {
    api.addDashboard('Main', [ALL_GROUP]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: menu }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Export' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('main.openshock.json');
    const buffer = await readFile(await download.path());
    const file = { name: 'x.json', mimeType: 'application/json', buffer };
    await page.locator('input[type=file]').setInputFiles(file);
    await expect(page.getByRole('tab', { name: 'Main' })).toHaveCount(2);
    expect(api.savedWidgets(1)[0].source).toEqual(ALL_GROUP.source);
    await page.locator('input[type=file]').setInputFiles({ ...file, buffer: Buffer.from('{}') });
    await expect(page.getByText("This file isn't an exported dashboard.")).toBeVisible();
  });

  test('fullscreen covers the app and can be left', async ({ page, api }) => {
    api.addDashboard('Main', [ALL_GROUP]);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Fullscreen' }).click();
    const exit = page.getByRole('button', { name: 'Exit fullscreen' });
    await expect(exit).toBeVisible();
    // Playwright only reports a click target as reachable when nothing covers it.
    await page.getByRole('button', { name: 'Vibrate' }).click();
    const corner = await page.evaluate(() => {
      const at = document.elementFromPoint(5, 5);
      return !!at?.closest('[data-slot="sidebar"], header');
    });
    expect(corner).toBe(false);
    await exit.click();
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible();
  });

  test('adding a block in fullscreen leaves it, so the editor can be used', async ({
    page,
    api,
  }) => {
    api.addDashboard('Main', []);
    await page.goto('/dashboards');
    await page.getByRole('button', { name: 'Fullscreen' }).click();
    await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
    await page.getByRole('button', { name: 'Add block' }).click();
    await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });
});
