import { expect, test } from './lib/test-fixtures';

test.describe('public profiles and custom URLs', () => {
  test('profile is private by default', async ({ browser, user }) => {
    const anon = await browser.newContext();
    const page = await anon.newPage();
    await page.goto(`/u/${user.credentials.username}`);
    await expect(page.getByText('Profile not found')).toBeVisible();
    await anon.close();
  });

  test('custom URL, public profile and default public share', async ({
    authedPage,
    browser,
    user,
  }) => {
    const username = user.credentials.username;
    const page = authedPage;

    // Create a public share with a custom URL
    await page.goto('/shares/public');
    await page.getByRole('main').getByRole('button', { name: 'New Share' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Profile Share');
    await dialog.getByLabel('Custom URL').fill('Bad--Slug');
    await expect(dialog.getByText(/use 2-32 lowercase letters/i)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();
    await dialog.getByLabel('Custom URL').fill('Fun-Times');
    await expect(dialog.getByText(`/u/${username}/fun-times`)).toBeVisible();
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('Created new public share')).toBeVisible();
    await expect(page.getByRole('main').locator('input[readonly]')).toHaveValue(
      new RegExp(`/u/${username}/fun-times$`)
    );

    // Change the custom URL from the edit page
    await page.getByRole('heading', { name: 'Profile Share' }).click();
    await expect(page).toHaveURL(/\/shares\/public\/[0-9a-f-]+$/);
    await page.goto(`${page.url()}/edit`);
    const settings = page.locator('[data-slot="card"]', { hasText: 'Name, custom URL and expiry' });
    await settings.getByLabel('Custom URL').fill('renamed');
    await settings.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Public share updated')).toBeVisible();

    // Make the profile public with pronouns, bio, a social and the default share
    await page.goto('/profile');
    await page.getByRole('switch', { name: /make my profile public/i }).click();
    await page.getByRole('textbox', { name: 'Pronouns' }).fill('they/them');
    await page.getByRole('textbox', { name: 'Bio' }).fill('Hello from the e2e suite');
    await page.getByRole('button', { name: 'Add social' }).click();
    await page.getByPlaceholder('https://example.com').fill('https://example.org/me');
    await page.getByRole('combobox').filter({ hasText: 'None' }).click();
    await page.getByRole('option', { name: 'Profile Share' }).click();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    // Visitors without an account see the profile, the default share and the custom URL
    const anon = await browser.newContext();
    const visitor = await anon.newPage();

    await visitor.goto(`/u/${username}`);
    await expect(visitor.getByText('Hello from the e2e suite')).toBeVisible();
    await expect(visitor.getByText('they/them')).toBeVisible();
    await expect(visitor.getByRole('link', { name: /example\.org\/me/ })).toHaveAttribute(
      'href',
      'https://example.org/me'
    );
    await expect(visitor.getByRole('heading', { name: 'Profile Share' })).toBeVisible();
    await expect(visitor.getByRole('button', { name: 'Enter as Guest' })).toBeVisible();

    await visitor.goto(`/u/${username}/renamed`);
    await expect(visitor.getByRole('heading', { name: 'Profile Share' })).toBeVisible();
    await expect(visitor.getByText('Hello from the e2e suite')).toBeVisible();

    await visitor.goto(`/u/${username}/fun-times`);
    await expect(visitor.getByText(/its custom URL has changed/i)).toBeVisible();

    await anon.close();
  });
});
