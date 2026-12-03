import { expect, test } from './lib/test-fixtures';

test.describe('public share passwords', () => {
  test('visitors unlock a password protected public share', async ({
    authedPage,
    browser,
    user,
  }) => {
    const username = user.credentials.username;
    const page = authedPage;

    // Create a password protected public share
    await page.goto('/shares/public');
    await page.getByRole('main').getByRole('button', { name: 'New Share' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Locked Share');
    await dialog.getByLabel('Custom URL').fill('locked');
    await dialog.getByLabel('Password (optional)').fill('abc');
    await expect(dialog.getByText('Use 4 to 128 characters.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();
    await dialog.getByLabel('Password (optional)').fill('open sesame');
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('Created new public share')).toBeVisible();
    await expect(page.getByLabel('Password protected')).toBeVisible();

    // A visitor has to enter the password first
    const anon = await browser.newContext();
    const visitor = await anon.newPage();
    await visitor.goto(`/u/${username}/locked`);
    await expect(visitor.getByRole('heading', { name: 'Locked Share' })).toBeVisible();
    await expect(visitor.getByText('This public share is password protected.')).toBeVisible();
    await expect(visitor.getByRole('button', { name: 'Enter as Guest' })).toBeHidden();

    await visitor.getByLabel('Password').fill('wrong password');
    await visitor.getByRole('button', { name: 'Unlock' }).click();
    await expect(visitor.getByText('Incorrect password')).toBeVisible();

    await visitor.getByLabel('Password').fill('open sesame');
    await visitor.getByRole('button', { name: 'Unlock' }).click();
    await expect(visitor.getByRole('button', { name: 'Enter as Guest' })).toBeVisible();

    // The unlock is remembered for the tab
    await visitor.reload();
    await expect(visitor.getByRole('button', { name: 'Enter as Guest' })).toBeVisible();

    // Changing the password locks the visitor out again
    await page.getByRole('heading', { name: 'Locked Share' }).click();
    await expect(page).toHaveURL(/\/shares\/public\/[0-9a-f-]+$/);
    await page.goto(`${page.url()}/edit`);
    const passwordCard = page.locator('[data-slot="card"]', {
      hasText: 'Visitors have to enter it',
    });
    await passwordCard.getByLabel('New password').fill('new secret');
    await passwordCard.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Password saved')).toBeVisible();

    await visitor.reload();
    await expect(visitor.getByText('This public share is password protected.')).toBeVisible();

    // Removing it opens the share
    await passwordCard.getByRole('button', { name: 'Remove password' }).click();
    await expect(page.getByText('Password removed')).toBeVisible();
    await expect(passwordCard.getByText(/No password/)).toBeVisible();

    await visitor.reload();
    await expect(visitor.getByRole('button', { name: 'Enter as Guest' })).toBeVisible();

    // Adding a password sends a visitor who is in control back to the password prompt
    await visitor.getByRole('button', { name: 'Enter as Guest' }).click();
    await visitor.getByPlaceholder('Guest Name').fill('Visitor');
    await visitor.getByRole('button', { name: 'Enter', exact: true }).click();
    await expect(visitor.getByText('This public share is password protected.')).toBeHidden();

    await passwordCard.getByLabel('Password', { exact: true }).fill('another secret');
    await passwordCard.getByRole('button', { name: 'Set password' }).click();
    await expect(page.getByText('Password saved')).toBeVisible();

    await expect(
      visitor.getByText('The owner set a new password. Enter it to continue.')
    ).toBeVisible();

    await anon.close();
  });
});
