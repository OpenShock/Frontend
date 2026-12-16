import { PermissionType } from '#lib/api/index.js';
import { m } from '#lib/paraglide/messages.js';
import KeyRound from '@lucide/svelte/icons/key-round';
import Link from '@lucide/svelte/icons/link';
import Router from '@lucide/svelte/icons/router';
import Users from '@lucide/svelte/icons/users';
import Zap from '@lucide/svelte/icons/zap';
import type { Component } from 'svelte';

// The API names a permission `<category>.<action>`; both halves get a label here.
// Unknown segments fall back to the raw name, so a new permission still renders.
const CATEGORY_LABELS: Record<string, () => string> = {
  shockers: m.token_perm_category_shockers,
  devices: m.token_perm_category_devices,
  usershares: m.token_perm_category_usershares,
  publicshares: m.token_perm_category_publicshares,
};

const CATEGORY_ICONS: Record<string, Component> = {
  shockers: Zap,
  devices: Router,
  usershares: Users,
  publicshares: Link,
};

const ACTION_LABELS: Record<string, () => string> = {
  use: m.token_perm_use,
  edit: m.token_perm_edit,
  pause: m.token_perm_pause,
  auth: m.token_perm_auth,
};

// Plain-language sentence for each permission ("Control your shockers").
const DESCRIPTIONS: Record<string, () => string> = {
  [PermissionType.ShockersUse]: m.token_consent_perm_shockers_use,
  [PermissionType.ShockersEdit]: m.token_consent_perm_shockers_edit,
  [PermissionType.ShockersPause]: m.token_consent_perm_shockers_pause,
  [PermissionType.DevicesEdit]: m.token_consent_perm_devices_edit,
  [PermissionType.DevicesAuth]: m.token_consent_perm_devices_auth,
  [PermissionType.UsersharesEdit]: m.token_consent_perm_usershares_edit,
  [PermissionType.UsersharesPause]: m.token_consent_perm_usershares_pause,
  [PermissionType.PublicsharesEdit]: m.token_consent_perm_publicshares_edit,
  [PermissionType.PublicsharesPause]: m.token_consent_perm_publicshares_pause,
};

export function permissionCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category]?.() ?? category;
}

export function permissionActionLabel(action: string): string {
  return ACTION_LABELS[action]?.() ?? action;
}

export function permissionCategoryIcon(category: string): Component {
  return CATEGORY_ICONS[category] ?? KeyRound;
}

export function permissionDescription(permission: string): string {
  const described = DESCRIPTIONS[permission]?.();
  if (described) return described;
  const [category, action] = permission.split('.');
  return `${permissionCategoryLabel(category)}: ${permissionActionLabel(action)}`;
}

export type PermissionCategory = { name: string; perms: { action: string; key: PermissionType }[] };

/** Every known permission, grouped by category in API order. */
export const permissionCategories: PermissionCategory[] = Object.values(PermissionType).reduce(
  (acc: PermissionCategory[], key) => {
    const [category, action] = key.split('.');
    const cat = acc.find((c) => c.name === category);
    if (cat) cat.perms.push({ action, key });
    else acc.push({ name: category, perms: [{ action, key }] });
    return acc;
  },
  []
);
