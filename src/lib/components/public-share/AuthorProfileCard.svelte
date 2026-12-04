<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { BasicUserInfo, PublicUserProfileDetails } from '#lib/api/index.js';
  import { socialDisplayValue, socialPlatformLabel, socialUrl } from '#lib/utils/socials.js';
  import { ExternalLink } from '@lucide/svelte';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { cn, copyToClipboard } from '@openshock/svelte-core/utils';
  import type { Snippet } from 'svelte';

  interface Props {
    user: BasicUserInfo;
    profile?: PublicUserProfileDetails | null;
    /** Link for the name, e.g. to the profile page. */
    href?: string;
    class?: string;
    /** Extra content at the bottom of the card. */
    children?: Snippet;
  }

  let { user, profile, href, class: className, children }: Props = $props();

  const pronouns = $derived(profile?.pronouns);
  const bio = $derived(profile?.bio);
  const socials = $derived(profile?.socials ?? []);
</script>

<Card.Root class={cn('w-full', className)}>
  <Card.Content class="flex flex-col gap-4">
    <div class="flex items-center gap-4">
      <Avatar.Root class="size-16 shrink-0">
        <Avatar.Image src={user.image} alt={m.common_user_avatar()} />
        <Avatar.Fallback class="text-xl">{user.name.charAt(0)}</Avatar.Fallback>
      </Avatar.Root>
      <div class="flex min-w-0 flex-col">
        {#if href}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass a resolved path -->
          <a {href} class="truncate text-xl font-semibold hover:underline">{user.name}</a>
        {:else}
          <span class="truncate text-xl font-semibold">{user.name}</span>
        {/if}
        {#if pronouns}
          <span class="text-muted-foreground text-sm">{pronouns}</span>
        {/if}
      </div>
    </div>

    {#if bio}
      <p class="text-sm break-words whitespace-pre-line">{bio}</p>
    {/if}

    {#if socials.length > 0}
      <ul class="flex flex-wrap gap-2">
        {#each socials as social, i (i)}
          {@const url = socialUrl(social)}
          {@const display = socialDisplayValue(social)}
          <li>
            {#if url}
              <!-- eslint-disable svelte/no-navigation-without-resolve -- external link -->
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                class="border-border/60 hover:bg-accent flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors"
              >
                <span class="text-muted-foreground">{socialPlatformLabel(social.platform)}</span>
                <span class="max-w-48 truncate font-medium">{display}</span>
                <ExternalLink class="size-3 opacity-60" />
              </a>
              <!-- eslint-enable svelte/no-navigation-without-resolve -->
            {:else}
              <button
                type="button"
                title={m.common_copy()}
                onclick={() => copyToClipboard(social.value, m.common_copied())}
                class="border-border/60 hover:bg-accent flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors"
              >
                <span class="text-muted-foreground">{socialPlatformLabel(social.platform)}</span>
                <span class="max-w-48 truncate font-medium">{display}</span>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {@render children?.()}
  </Card.Content>
</Card.Root>
