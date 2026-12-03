// Mirrors ApiHardLimits.PublicSharePassword*Length
export const PUBLIC_SHARE_PASSWORD_MIN_LENGTH = 4;
export const PUBLIC_SHARE_PASSWORD_MAX_LENGTH = 128;

const storageKey = (shareId: string) => `public-share-unlock:${shareId}`;

/** The unlock token for a password-protected public share, kept for this browser tab. */
export function getUnlockToken(shareId: string): string | null {
  try {
    return sessionStorage.getItem(storageKey(shareId));
  } catch {
    return null;
  }
}

export function setUnlockToken(shareId: string, token: string) {
  try {
    sessionStorage.setItem(storageKey(shareId), token);
  } catch {
    // Storage unavailable (private mode): the visitor enters the password again on reload
  }
}

export function clearUnlockToken(shareId: string) {
  try {
    sessionStorage.removeItem(storageKey(shareId));
  } catch {
    // Nothing stored
  }
}

/** Headers for loading a public share with its unlock token, if there is one. */
export function unlockHeaders(token: string | null) {
  return token ? { OpenShockPublicShareUnlock: token } : undefined;
}

export function isValidSharePassword(password: string) {
  return (
    password.length >= PUBLIC_SHARE_PASSWORD_MIN_LENGTH &&
    password.length <= PUBLIC_SHARE_PASSWORD_MAX_LENGTH
  );
}
