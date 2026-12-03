// Mirrors the backend's SlugValidator and ApiHardLimits.PublicShareSlug*Length.
export const SLUG_MIN_LENGTH = 2;
export const SLUG_MAX_LENGTH = 32;

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function normalizeSlug(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidSlug(slug: string): boolean {
  return (
    slug.length >= SLUG_MIN_LENGTH && slug.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(slug)
  );
}
