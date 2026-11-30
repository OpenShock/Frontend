import { getBackendURL } from '#lib/utils/url.js';
import { GetJson, PostJson } from './base';
import type { LoginOkResponse, OAuthFinalizeRequest, OAuthSignupData } from './models';
import { TransformLoginOkResponse, TransformOAuthSignupData } from './transformers';

/**
 * @param activationToken Token from the activation email. Signing in with the provider linked to a not yet
 *   activated account then activates it.
 */
export function GetOAuthAuthorizeUrl(
  provider: string,
  flow: 'LoginOrCreate' | 'Link',
  activationToken?: string
): string {
  const url = getBackendURL(`1/oauth/${encodeURIComponent(provider)}/authorize`);

  url.searchParams.set('flow', flow);
  if (activationToken) url.searchParams.set('activationToken', activationToken);

  return url.href;
}

export async function OAuthSignupGetData(provider: string) {
  return GetJson<OAuthSignupData>(
    `1/oauth/${encodeURIComponent(provider)}/signup-data`,
    200,
    TransformOAuthSignupData
  );
}

export async function OAuthSignupFinalize(
  provider: string,
  payload: OAuthFinalizeRequest
): Promise<LoginOkResponse> {
  return PostJson(
    `1/oauth/${encodeURIComponent(provider)}/signup-finalize`,
    payload,
    200,
    TransformLoginOkResponse
  );
}
