import { resolve } from '$app/paths';
import { redirect } from '@sveltejs/kit';

// Reset links from before resets used a mailed code no longer work; the reset page offers to ask for a new one.
export function load() {
  redirect(308, resolve('reset-password'));
}
