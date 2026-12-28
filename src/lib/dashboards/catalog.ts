import type {
  OwnerShockerResponse,
  ShockerLimits,
  ShockerPermissions,
  ShockerResponse,
} from '#lib/api/index.js';
import type { OwnHub } from '#lib/state/hubs-state.svelte.js';
import type { WidgetSource, WidgetView } from './layout';

/** A shocker the user can control, whether it's their own or shared with them. */
export interface CatalogShocker {
  id: string;
  name: string;
  hubId: string;
  hubName: string;
  isPaused: boolean;
  limits: ShockerLimits;
  permissions: ShockerPermissions;
  /** Owner of a shared shocker; `null` for the user's own shockers. */
  owner: { id: string; name: string } | null;
  /** The full response for own shockers, needed by the pause button and shocker menu. */
  own: ShockerResponse | null;
}

export interface CatalogHub {
  id: string;
  name: string;
  owner: { id: string; name: string } | null;
  shockerIds: string[];
}

export interface CatalogOwner {
  id: string;
  name: string;
  image: string;
  shockerIds: string[];
}

export interface ShockerCatalog {
  shockers: Map<string, CatalogShocker>;
  hubs: Map<string, CatalogHub>;
  owners: Map<string, CatalogOwner>;
}

export function buildCatalog(
  ownHubs: Iterable<[string, OwnHub]>,
  sharedOwners: readonly OwnerShockerResponse[]
): ShockerCatalog {
  const shockers = new Map<string, CatalogShocker>();
  const hubs = new Map<string, CatalogHub>();
  const owners = new Map<string, CatalogOwner>();

  for (const [hubId, hub] of ownHubs) {
    hubs.set(hubId, {
      id: hubId,
      name: hub.name,
      owner: null,
      shockerIds: hub.shockers.map((s) => s.id),
    });
    for (const s of hub.shockers) {
      shockers.set(s.id, {
        id: s.id,
        name: s.name,
        hubId,
        hubName: hub.name,
        isPaused: s.isPaused,
        limits: s.limits,
        permissions: s.permissions,
        owner: null,
        own: s,
      });
    }
  }

  for (const ownerEntry of sharedOwners) {
    const owner = { id: ownerEntry.id, name: ownerEntry.name };
    const ownerShockerIds: string[] = [];
    for (const device of ownerEntry.devices) {
      // A hub can't be both owned and shared; if it somehow is, the own entry wins.
      if (!hubs.has(device.id)) {
        hubs.set(device.id, {
          id: device.id,
          name: device.name,
          owner,
          shockerIds: device.shockers.map((s) => s.id),
        });
      }
      for (const s of device.shockers) {
        ownerShockerIds.push(s.id);
        if (shockers.has(s.id)) continue;
        shockers.set(s.id, {
          id: s.id,
          name: s.name,
          hubId: device.id,
          hubName: device.name,
          isPaused: s.isPaused,
          limits: s.limits,
          permissions: s.permissions,
          owner,
          own: null,
        });
      }
    }
    owners.set(owner.id, { ...owner, image: ownerEntry.image, shockerIds: ownerShockerIds });
  }

  return { shockers, hubs, owners };
}

export interface ResolvedSource {
  /** Shockers the block currently controls. */
  shockers: CatalogShocker[];
  /** Fallback display name derived from the source (shocker, hub or owner name). */
  name: string | null;
  /** True when the source no longer exists (shocker deleted, share revoked, hub removed). */
  missing: boolean;
  /** How many of a group's shockers no longer exist. The rest of the group keeps working. */
  missingCount: number;
}

export function resolveSource(source: WidgetSource, catalog: ShockerCatalog): ResolvedSource {
  const pick = (ids: readonly string[]) =>
    ids.map((id) => catalog.shockers.get(id)).filter((s): s is CatalogShocker => !!s);

  switch (source.kind) {
    case 'own':
      return {
        shockers: [...catalog.shockers.values()].filter((s) => !s.owner),
        name: null,
        missing: false,
        missingCount: 0,
      };
    case 'shocker': {
      const shocker = catalog.shockers.get(source.shockerId);
      return {
        shockers: shocker ? [shocker] : [],
        name: shocker?.name ?? null,
        missing: !shocker,
        missingCount: 0,
      };
    }
    case 'group': {
      const shockers = pick(source.shockerIds);
      return {
        shockers,
        name: null,
        missing: shockers.length === 0,
        missingCount: source.shockerIds.length - shockers.length,
      };
    }
    case 'hub': {
      const hub = catalog.hubs.get(source.hubId);
      return {
        shockers: hub ? pick(hub.shockerIds) : [],
        name: hub?.name ?? null,
        missing: !hub,
        missingCount: 0,
      };
    }
    case 'owner': {
      const owner = catalog.owners.get(source.ownerId);
      return {
        shockers: owner ? pick(owner.shockerIds) : [],
        name: owner?.name ?? null,
        missing: !owner,
        missingCount: 0,
      };
    }
  }
}

/** Own shockers allow live control unless denied; shared ones only when it was granted. */
export function allowsLive(shocker: CatalogShocker): boolean {
  return shocker.owner ? !!shocker.permissions.live : shocker.permissions.live !== false;
}

/** Clamps a combined command to one shocker's limits. Durations are in seconds. */
export function clampToLimits(
  shocker: Pick<CatalogShocker, 'limits'>,
  intensity: number,
  durationSeconds: number
): { intensity: number; duration: number } {
  const maxIntensity = shocker.limits.intensity ?? Infinity;
  const maxDuration = shocker.limits.duration != null ? shocker.limits.duration / 1000 : Infinity;
  return {
    intensity: Math.min(intensity, maxIntensity),
    duration: Math.min(durationSeconds, maxDuration),
  };
}

/**
 * What a new block uses until something else is picked: the user's own shockers or, without any,
 * those of one person sharing with them. Not of everyone sharing, as a new block may trigger all
 * its shockers at once, and that shouldn't reach several people unless it was chosen.
 */
export function defaultSource(catalog: ShockerCatalog, view: WidgetView): WidgetSource {
  const hasOwn = [...catalog.shockers.values()].some((s) => !s.owner);
  const [owner] = catalog.owners.values();
  // Logs and stats only exist for own shockers.
  if (!hasOwn && owner && (view === 'control' || view === 'presets')) {
    return { kind: 'owner', ownerId: owner.id };
  }
  return { kind: 'own' };
}
