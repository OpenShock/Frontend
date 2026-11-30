import { getBackendURL } from '#lib/utils/url.js';
import { ResponseError } from './ResponseError';

/** Set by the API on signup while the account awaits activation; removed on login or once activated. */
export const ACTIVATION_RESEND_COOKIE = 'openShockActivationResend';

/**
 * Whether this browser can ask for the activation email again. Presence only: the API still decides whether
 * the cookie is valid (it may have expired, or the account may have been activated elsewhere).
 */
export function hasActivationResendCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie
    .split(';')
    .some((c) => c.trimStart().startsWith(`${ACTIVATION_RESEND_COOKIE}=`));
}

export type ResendActivationResult = 'sent' | 'throttled' | 'unavailable';

/**
 * Asks the API to resend the activation email for the account this browser just signed up. The account is
 * identified by the cookie the API set on signup, so there is no body.
 *
 * - `sent`: a new activation email was enqueued.
 * - `throttled`: one was sent too recently (one per 10 minutes, five per day).
 * - `unavailable`: no pending activation for this browser (cookie missing/expired, or already activated).
 */
export async function ResendActivationEmail(): Promise<ResendActivationResult> {
  const url = getBackendURL('1/account/activate/resend');

  const res = await fetch(url, {
    method: 'POST',
    headers: { accept: 'application/json' },
    credentials: 'include',
    redirect: 'error',
  });

  if (res.ok) return 'sent';
  if (res.status === 429) return 'throttled';
  if (res.status === 400) return 'unavailable';

  // handleApiError reads problem details from `body`, so parse it here.
  // A non-JSON body leaves it undefined.
  const body: unknown = await res.json().catch(() => undefined);
  throw new ResponseError(res, `Unexpected status ${res.status} for POST ${url}`, body);
}

export type VerifyEmailChangeResult = 'verified' | 'invalid' | 'in-use';

/**
 * Confirms a pending email change. The API only accepts the token from a signed-in session of the account
 * that requested the change, so this is only called from the signed-in part of the app.
 */
export async function VerifyEmailChange(token: string): Promise<VerifyEmailChangeResult> {
  const url = getBackendURL('1/account/email-change/verify');
  url.searchParams.set('token', token);

  const res = await fetch(url, {
    method: 'POST',
    headers: { accept: 'application/json' },
    credentials: 'include',
    redirect: 'error',
  });

  if (res.ok) return 'verified';
  if (res.status === 400) return 'invalid';
  if (res.status === 409) return 'in-use';

  const body: unknown = await res.json().catch(() => undefined);
  throw new ResponseError(res, `Unexpected status ${res.status} for POST ${url}`, body);
}

export type ActivateAccountResult =
  | { status: 'activated' }
  | { status: 'invalid' }
  | {
      /**
       * The link is valid, but this is not the browser that signed up, so the API also wants proof the
       * account is the visitor's: its password, or a sign-in with one of the linked providers.
       */
      status: 'credential-required';
      hasPassword: boolean;
      oauthProviders: string[];
      passwordInvalid: boolean;
    };

/**
 * Activates the account an emailed activation token belongs to. In the browser that signed up the token is
 * enough (the API recognizes it by a cookie); anywhere else the API answers `credential-required` first.
 */
export async function ActivateAccount(
  token: string,
  password?: string
): Promise<ActivateAccountResult> {
  const url = getBackendURL('1/account/activate');
  url.searchParams.set('token', token);

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(password ? { password } : {}),
    credentials: 'include',
    redirect: 'error',
  });

  if (res.ok) return { status: 'activated' };
  if (res.status === 400) return { status: 'invalid' };

  const body: unknown = await res.json().catch(() => undefined);
  if (
    res.status === 403 &&
    isRecord(body) &&
    body.type === 'Account.Activation.CredentialRequired'
  ) {
    return {
      status: 'credential-required',
      hasPassword: body.hasPassword === true,
      oauthProviders: Array.isArray(body.oauthProviders)
        ? body.oauthProviders.filter((p): p is string => typeof p === 'string')
        : [],
      passwordInvalid: body.passwordInvalid === true,
    };
  }

  throw new ResponseError(res, `Unexpected status ${res.status} for POST ${url}`, body);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
