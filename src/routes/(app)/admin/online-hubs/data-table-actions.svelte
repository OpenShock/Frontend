<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { TableActionMenu } from '@openshock/svelte-core/components';
  import * as DropdownMenu from '@openshock/svelte-core/components/ui/dropdown-menu';
  import { copyToClipboard } from '@openshock/svelte-core/utils';
  import { Copy, Cpu, User } from '@lucide/svelte';
  import type { OnlineHub } from './columns';

  interface Props {
    hub: OnlineHub;
  }

  let { hub }: Props = $props();

  const copyId = () => copyToClipboard(hub.id, 'ID copied to clipboard');
  const copyUserId = () => copyToClipboard(hub.owner.id, 'User ID copied to clipboard');
</script>

<TableActionMenu>
  <DropdownMenu.Label>Hub</DropdownMenu.Label>
  <DropdownMenu.Group>
    <DropdownMenu.Item class="cursor-pointer" onclick={() => goto(resolve(`admin/hubs/${hub.id}`))}>
      <Cpu class="size-4" />
      {m.admin_hub_view()}
    </DropdownMenu.Item>
    <DropdownMenu.Item
      class="cursor-pointer"
      onclick={() => goto(resolve(`admin/users/${hub.owner.id}`))}
    >
      <User class="size-4" />
      View User
    </DropdownMenu.Item>
    <DropdownMenu.Separator />
    <DropdownMenu.Item class="cursor-pointer" onclick={copyId}>
      <Copy class="size-4" />
      Copy ID
    </DropdownMenu.Item>
    <DropdownMenu.Item class="cursor-pointer" onclick={copyUserId}>
      <Copy class="size-4" />
      Copy User ID
    </DropdownMenu.Item>
  </DropdownMenu.Group>
</TableActionMenu>
