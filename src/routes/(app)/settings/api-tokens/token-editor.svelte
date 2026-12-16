<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { PermissionType, type ShockerControlSettings } from '#lib/api/index.js';
  import {
    permissionCategories,
    permissionCategoryIcon,
    permissionCategoryLabel,
    permissionDescription,
  } from '#lib/i18n/token-permissions.js';
  import ExpirationPicker from '#lib/components/ExpirationPicker.svelte';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import { Checkbox } from '@openshock/svelte-core/components/ui/checkbox';
  import type { ValidationResult } from '@openshock/svelte-core/types';
  import ShockerControlSettingsEditor from './shocker-control-settings.svelte';

  interface Props {
    name: string;
    nameValidationResult: ValidationResult;
    permissions: PermissionType[];
    shockerControl: ShockerControlSettings;
    /** Omit to hide the expiration section (tokens can't change expiry after creation). */
    expire?: string;
    expireInstant?: Temporal.Instant | null;
    showExpiration?: boolean;
  }

  let {
    name = $bindable(),
    nameValidationResult,
    permissions = $bindable(),
    shockerControl = $bindable(),
    expire = $bindable('never'),
    expireInstant = $bindable(null),
    showExpiration = false,
  }: Props = $props();

  function has(key: PermissionType) {
    return permissions.includes(key);
  }

  function toggle(key: PermissionType, on: boolean) {
    permissions = on ? [...new Set([...permissions, key])] : permissions.filter((p) => p !== key);
  }

  function toggleCategory(keys: PermissionType[], on: boolean) {
    permissions = on
      ? [...new Set([...permissions, ...keys])]
      : permissions.filter((p) => !keys.includes(p));
  }
</script>

<div class="flex flex-col gap-6">
  <section class="flex flex-col gap-1">
    <TextInput
      label={m.token_name_label()}
      placeholder={m.token_name_placeholder()}
      bind:value={name}
      validationResult={nameValidationResult}
    />
    <p class="text-muted-foreground text-xs">{m.token_editor_name_desc()}</p>
  </section>

  {#if showExpiration}
    <section>
      <ExpirationPicker bind:option={expire} bind:instant={expireInstant} />
    </section>
  {/if}

  <section class="flex flex-col gap-3">
    <div>
      <h2 class="text-sm font-medium">{m.token_permissions()}</h2>
      <p class="text-muted-foreground text-xs">{m.token_editor_permissions_desc()}</p>
    </div>

    {#each permissionCategories as category (category.name)}
      {@const keys = category.perms.map((p) => p.key)}
      {@const count = keys.filter(has).length}
      {@const Icon = permissionCategoryIcon(category.name)}
      {@const label = permissionCategoryLabel(category.name)}
      <div
        class={[
          'overflow-hidden rounded-lg border transition-colors',
          count > 0 && 'border-primary/40',
        ]}
      >
        <label class="bg-muted/40 flex cursor-pointer items-center gap-3 px-4 py-2.5">
          <div
            class={[
              'flex size-7 items-center justify-center rounded-md',
              count > 0 ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
            ]}
          >
            <Icon class="size-4" />
          </div>
          <span class="flex-1 text-sm font-medium">{label}</span>
          <span class="text-muted-foreground text-xs tabular-nums">{count}/{keys.length}</span>
          <Checkbox
            checked={count === keys.length}
            indeterminate={count > 0 && count < keys.length}
            onCheckedChange={(v) => toggleCategory(keys, v)}
            aria-label={m.token_editor_select_all({ category: label })}
          />
        </label>

        <ul class="divide-y border-t">
          {#each category.perms as perm (perm.key)}
            <li>
              <label class="hover:bg-muted/30 flex cursor-pointer items-center gap-3 px-4 py-2.5">
                <span class="flex flex-1 flex-col">
                  <span class="text-sm">{permissionDescription(perm.key)}</span>
                  <code class="text-muted-foreground text-[11px]">{perm.key}</code>
                </span>
                <Checkbox checked={has(perm.key)} onCheckedChange={(v) => toggle(perm.key, v)} />
              </label>

              {#if perm.key === PermissionType.ShockersUse && has(perm.key)}
                <div class="bg-muted/20 border-t px-4 py-4">
                  <div class="mb-4">
                    <h3 class="text-sm font-medium">{m.token_editor_limits()}</h3>
                    <p class="text-muted-foreground text-xs">{m.token_editor_limits_desc()}</p>
                  </div>
                  <ShockerControlSettingsEditor bind:settings={shockerControl} />
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </section>
</div>
