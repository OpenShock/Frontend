<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    authenticatedAccountGetProfile,
    authenticatedAccountGetSelf,
    authenticatedAccountUpdateProfile,
    shareLinksList,
    SocialPlatform,
  } from '#lib/api/index.js';
  import type { OwnPublicShareResponse, UserProfileSocial } from '#lib/api/index.js';
  import { ExternalLink, Plus, RotateCw, Trash2, TriangleAlert } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import * as Select from '@openshock/svelte-core/components/ui/select';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { Switch } from '@openshock/svelte-core/components/ui/switch';
  import { Textarea } from '@openshock/svelte-core/components/ui/textarea';
  import AuthorProfileCard from '#lib/components/public-share/AuthorProfileCard.svelte';
  import ShareLinkInput from '#lib/components/ShareLinkInput.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import CardsSkeleton from '#lib/components/loading/CardsSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { profilePath } from '#lib/utils/public-share.js';
  import {
    isValidSocialValue,
    MAX_SOCIALS,
    normalizeSocialValue,
    socialPlaceholders,
    socialPlatformLabel,
    socialPlatforms,
  } from '#lib/utils/socials.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import AvatarCard, { type AvatarSettings } from './avatar-card.svelte';

  // Mirrors ApiHardLimits.UserProfile*MaxLength
  const PRONOUNS_MAX_LENGTH = 32;
  const BIO_MAX_LENGTH = 1000;
  const NO_DEFAULT_SHARE = 'none';

  registerBreadcrumbs(() => [{ label: m.profile_title() }]);

  type Form = {
    isPublic: boolean;
    pronouns: string;
    bio: string;
    socials: UserProfileSocial[];
    defaultPublicShareId: string;
  };

  let loading = $state(true);
  let loadFailed = $state(false);
  let saving = $state(false);
  let shares = $state<OwnPublicShareResponse[]>([]);
  let saved = $state<Form | null>(null);
  let avatarSettings = $state<AvatarSettings>({ hasAvatar: false, useGravatar: true });
  let form = $state<Form>({
    isPublic: false,
    pronouns: '',
    bio: '',
    socials: [],
    defaultPublicShareId: NO_DEFAULT_SHARE,
  });

  const self = $derived(userState.self);

  const socialsValid = $derived(form.socials.every((s) => isValidSocialValue(s.platform, s.value)));
  const pronounsValid = $derived(form.pronouns.trim().length <= PRONOUNS_MAX_LENGTH);
  const bioValid = $derived(form.bio.trim().length <= BIO_MAX_LENGTH);
  const formValid = $derived(socialsValid && pronounsValid && bioValid);
  const hasChanges = $derived(saved !== null && JSON.stringify(form) !== JSON.stringify(saved));

  // The API only accepts an unexpired share as the default
  const activeShares = $derived(shares.filter(isActive));

  const selectedShareName = $derived(
    activeShares.find((s) => s.id === form.defaultPublicShareId)?.name ??
      m.profile_default_share_none()
  );

  function isActive(share: OwnPublicShareResponse) {
    return (
      !share.expiresOn || Temporal.Instant.compare(share.expiresOn, Temporal.Now.instant()) > 0
    );
  }

  function toForm(profile: {
    isPublic: boolean;
    pronouns?: string | null;
    bio?: string | null;
    socials: UserProfileSocial[];
    defaultPublicShareId?: string | null;
  }): Form {
    return {
      isPublic: profile.isPublic,
      pronouns: profile.pronouns ?? '',
      bio: profile.bio ?? '',
      socials: profile.socials.map((s) => ({ platform: s.platform, value: s.value })),
      defaultPublicShareId:
        shares.find((s) => s.id === profile.defaultPublicShareId && isActive(s))?.id ??
        NO_DEFAULT_SHARE,
    };
  }

  function applyProfile(profile: Parameters<typeof toForm>[0]) {
    form = toForm(profile);
    saved = toForm(profile);
  }

  async function load() {
    loading = true;
    loadFailed = false;
    try {
      const [profile, ownShares, account] = await Promise.all([
        authenticatedAccountGetProfile(),
        shareLinksList(),
        authenticatedAccountGetSelf(),
      ]);
      shares = ownShares.data ?? [];
      avatarSettings = { hasAvatar: account.hasAvatar, useGravatar: account.useGravatar };
      userState.setSelfAvatar(account.image);
      applyProfile(profile);
    } catch (error) {
      loadFailed = true;
      await handleApiError(error);
    } finally {
      loading = false;
    }
  }

  async function save() {
    if (saving || !formValid) return;
    saving = true;
    const submitted = JSON.stringify(form);
    try {
      const profile = await authenticatedAccountUpdateProfile({
        body: {
          isPublic: form.isPublic,
          pronouns: form.pronouns.trim() || null,
          bio: form.bio.trim() || null,
          socials: form.socials.map((s) => ({
            platform: s.platform,
            value: normalizeSocialValue(s.platform, s.value),
          })),
          defaultPublicShareId:
            form.defaultPublicShareId === NO_DEFAULT_SHARE ? null : form.defaultPublicShareId,
        },
      });
      // Keep edits made while the request was in flight
      if (JSON.stringify(form) === submitted) applyProfile(profile);
      else saved = toForm(profile);
      toast.success(m.profile_toast_saved());
    } catch (error) {
      await handleApiError(error);
    } finally {
      saving = false;
    }
  }

  function addSocial() {
    if (form.socials.length >= MAX_SOCIALS) return;
    form.socials.push({ platform: SocialPlatform.Website, value: '' });
  }

  function removeSocial(index: number) {
    form.socials.splice(index, 1);
  }

  onMount(load);
</script>

<Container>
  <PageHeader title={m.profile_title()} subtitle={m.profile_subtitle()}>
    {#if self && saved?.isPublic}
      <Button variant="outline" href={resolve(profilePath(self.name))}>
        <ExternalLink />{m.profile_view()}
      </Button>
    {/if}
  </PageHeader>

  {#if loading || !self}
    <CardsSkeleton cards={3} />
  {:else}
    <LoadedContent>
      {#if loadFailed}
        <EmptyState icon={TriangleAlert} title={m.profile_load_failed()}>
          <Button variant="outline" onclick={load}><RotateCw />{m.common_retry()}</Button>
        </EmptyState>
      {:else}
        <div class="grid w-full gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="flex min-w-0 flex-col gap-6">
            <AvatarCard {self} bind:settings={avatarSettings} />

            <Card.Root>
              <Card.Header>
                <Card.Title>{m.profile_public_title()}</Card.Title>
                <Card.Description>{m.profile_public_desc()}</Card.Description>
              </Card.Header>
              <Card.Content class="flex flex-col gap-4">
                <label
                  class="border-border/60 flex cursor-pointer items-center justify-between gap-4 rounded-md border px-4 py-3"
                >
                  <span class="flex flex-col">
                    <span class="text-sm font-medium">{m.profile_public_toggle()}</span>
                    <span class="text-muted-foreground text-xs">
                      {form.isPublic ? m.profile_public_on_hint() : m.profile_public_off_hint()}
                    </span>
                  </span>
                  <Switch bind:checked={form.isPublic} />
                </label>
                {#if form.isPublic}
                  <ShareLinkInput path={profilePath(self.name)} />
                {/if}
              </Card.Content>
            </Card.Root>

            <Card.Root>
              <Card.Header>
                <Card.Title>{m.profile_about_title()}</Card.Title>
                <Card.Description>{m.profile_about_desc()}</Card.Description>
              </Card.Header>
              <Card.Content class="flex flex-col gap-4">
                <TextInput
                  label={m.profile_pronouns()}
                  placeholder={m.profile_pronouns_placeholder()}
                  bind:value={form.pronouns}
                  validationResult={pronounsValid
                    ? null
                    : {
                        valid: false,
                        message: m.profile_too_long({ max: PRONOUNS_MAX_LENGTH }),
                      }}
                />

                <div class="flex flex-col gap-2">
                  <Label for="profile-bio">{m.profile_bio()}</Label>
                  <Textarea
                    id="profile-bio"
                    class="min-h-28"
                    placeholder={m.profile_bio_placeholder()}
                    bind:value={form.bio}
                    aria-invalid={!bioValid}
                  />
                  <span
                    class={[
                      'self-end text-xs',
                      bioValid ? 'text-muted-foreground' : 'text-destructive',
                    ]}
                  >
                    {form.bio.trim().length}/{BIO_MAX_LENGTH}
                  </span>
                </div>
              </Card.Content>
            </Card.Root>

            <Card.Root>
              <Card.Header>
                <Card.Title>{m.profile_socials()}</Card.Title>
                <Card.Description>{m.profile_socials_desc({ max: MAX_SOCIALS })}</Card.Description>
              </Card.Header>
              <Card.Content class="flex flex-col gap-3">
                {#each form.socials as social, i (i)}
                  {@const valid =
                    social.value === '' || isValidSocialValue(social.platform, social.value)}
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-2">
                      <Select.Root type="single" bind:value={social.platform}>
                        <Select.Trigger class="w-36 shrink-0">
                          {socialPlatformLabel(social.platform)}
                        </Select.Trigger>
                        <Select.Content>
                          <Select.Group>
                            {#each socialPlatforms as platform (platform)}
                              <Select.Item value={platform} label={socialPlatformLabel(platform)}>
                                {socialPlatformLabel(platform)}
                              </Select.Item>
                            {/each}
                          </Select.Group>
                        </Select.Content>
                      </Select.Root>
                      <Input
                        class="grow"
                        placeholder={socialPlaceholders[social.platform]}
                        bind:value={social.value}
                        aria-invalid={!valid}
                        aria-label={socialPlatformLabel(social.platform)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onclick={() => removeSocial(i)}
                        title={m.profile_socials_remove()}
                        aria-label={m.profile_socials_remove()}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    {#if !valid}
                      <p class="text-destructive text-xs">
                        {social.platform === SocialPlatform.Website
                          ? m.profile_social_invalid_website()
                          : m.profile_social_invalid_handle()}
                      </p>
                    {/if}
                  </div>
                {/each}

                <Button
                  variant="outline"
                  class="self-start"
                  onclick={addSocial}
                  disabled={form.socials.length >= MAX_SOCIALS}
                >
                  <Plus />{m.profile_socials_add()}
                </Button>
              </Card.Content>
            </Card.Root>

            <Card.Root>
              <Card.Header>
                <Card.Title>{m.profile_default_share()}</Card.Title>
                <Card.Description>{m.profile_default_share_desc()}</Card.Description>
              </Card.Header>
              <Card.Content>
                <Select.Root type="single" bind:value={form.defaultPublicShareId}>
                  <Select.Trigger class="w-full max-w-sm">{selectedShareName}</Select.Trigger>
                  <Select.Content>
                    <Select.Group>
                      <Select.Item value={NO_DEFAULT_SHARE} label={m.profile_default_share_none()}>
                        {m.profile_default_share_none()}
                      </Select.Item>
                      {#each activeShares as share (share.id)}
                        <Select.Item value={share.id} label={share.name}>{share.name}</Select.Item>
                      {/each}
                    </Select.Group>
                  </Select.Content>
                </Select.Root>
              </Card.Content>
            </Card.Root>

            <div class="flex justify-end">
              <Button disabled={saving || !hasChanges || !formValid} onclick={save}>
                {#if saving}<Spinner class="size-4" />{/if}
                {m.common_save_changes()}
              </Button>
            </div>
          </div>

          <div class="flex flex-col gap-2 lg:sticky lg:top-4 lg:self-start">
            <span class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {m.profile_preview()}
            </span>
            <AuthorProfileCard
              user={{ id: self.id, name: self.name, image: self.avatar }}
              profile={{
                pronouns: form.pronouns.trim() || null,
                bio: form.bio.trim() || null,
                socials: form.socials
                  .filter((s) => isValidSocialValue(s.platform, s.value))
                  .map((s) => ({
                    platform: s.platform,
                    value: normalizeSocialValue(s.platform, s.value),
                  })),
              }}
            />
          </div>
        </div>
      {/if}
    </LoadedContent>
  {/if}
</Container>
