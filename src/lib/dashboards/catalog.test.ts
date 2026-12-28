import type { OwnerShockerResponse } from '#lib/api/index.js';
import type { OwnHub } from '#lib/state/hubs-state.svelte.js';
import { describe, expect, it } from 'vitest';
import { buildCatalog, clampToLimits, defaultSource, resolveSource } from './catalog';

const perms = { shock: true, vibrate: true, sound: true, live: false };
const noLimits = { intensity: null, duration: null };

const ownHubs: [string, OwnHub][] = [
  [
    'hub-1',
    {
      id: 'hub-1',
      name: 'Bedroom',
      createdOn: undefined as never,
      shockers: [
        { id: 's1', name: 'Left', isPaused: false, permissions: perms, limits: noLimits } as never,
        { id: 's2', name: 'Right', isPaused: true, permissions: perms, limits: noLimits } as never,
      ],
    },
  ],
];

const shared: OwnerShockerResponse[] = [
  {
    id: 'owner-1',
    name: 'Alex',
    image: '',
    devices: [
      {
        id: 'hub-2',
        name: 'Alex hub',
        shockers: [
          {
            id: 's3',
            name: 'Collar',
            isPaused: false,
            permissions: perms,
            limits: { intensity: 40, duration: 2000 },
          },
        ],
      },
    ],
  },
];

describe('buildCatalog / resolveSource', () => {
  const catalog = buildCatalog(ownHubs, shared);

  it('indexes own and shared shockers', () => {
    expect([...catalog.shockers.keys()]).toEqual(['s1', 's2', 's3']);
    expect(catalog.shockers.get('s1')?.own).not.toBeNull();
    expect(catalog.shockers.get('s3')?.owner).toEqual({ id: 'owner-1', name: 'Alex' });
    expect(catalog.hubs.get('hub-2')?.owner?.name).toBe('Alex');
  });

  it('resolves every source kind', () => {
    const ids = (source: Parameters<typeof resolveSource>[0]) =>
      resolveSource(source, catalog).shockers.map((s) => s.id);
    expect(ids({ kind: 'shocker', shockerId: 's3' })).toEqual(['s3']);
    expect(ids({ kind: 'group', shockerIds: ['s3', 'gone', 's1'] })).toEqual(['s3', 's1']);
    expect(ids({ kind: 'hub', hubId: 'hub-1' })).toEqual(['s1', 's2']);
    expect(ids({ kind: 'owner', ownerId: 'owner-1' })).toEqual(['s3']);
  });

  it('counts the shockers a group has lost', () => {
    const group = (shockerIds: string[]) => resolveSource({ kind: 'group', shockerIds }, catalog);
    expect(group(['s3', 'gone', 's1'])).toMatchObject({ missing: false, missingCount: 1 });
    expect(group(['s1'])).toMatchObject({ missing: false, missingCount: 0 });
  });

  it('flags sources that no longer exist', () => {
    expect(resolveSource({ kind: 'shocker', shockerId: 'gone' }, catalog).missing).toBe(true);
    expect(resolveSource({ kind: 'hub', hubId: 'gone' }, catalog).missing).toBe(true);
    expect(resolveSource({ kind: 'owner', ownerId: 'gone' }, catalog).missing).toBe(true);
    expect(resolveSource({ kind: 'group', shockerIds: ['gone'] }, catalog).missing).toBe(true);
  });
});

describe('defaultSource', () => {
  const two = [...shared, { ...shared[0], id: 'owner-2', name: 'Sam' }];

  it('prefers own shockers', () => {
    expect(defaultSource(buildCatalog(ownHubs, two), 'control')).toEqual({ kind: 'own' });
  });

  it('uses a single owner when everything is shared', () => {
    const catalog = buildCatalog([], two);
    const first = { kind: 'owner', ownerId: 'owner-1' };
    expect(defaultSource(catalog, 'control')).toEqual(first);
    expect(defaultSource(catalog, 'presets')).toEqual(first);
  });

  it('stays with own shockers for activity, which shared ones have none of', () => {
    const catalog = buildCatalog([], two);
    expect(defaultSource(catalog, 'logs')).toEqual({ kind: 'own' });
    expect(defaultSource(catalog, 'stats')).toEqual({ kind: 'own' });
  });
});

describe('clampToLimits', () => {
  it('applies per-shocker limits (duration limit is in ms, values in seconds)', () => {
    expect(clampToLimits({ limits: { intensity: 40, duration: 2000 } }, 80, 5)).toEqual({
      intensity: 40,
      duration: 2,
    });
    expect(clampToLimits({ limits: noLimits }, 80, 5)).toEqual({ intensity: 80, duration: 5 });
  });
});
