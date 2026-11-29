/**
 * Compact, URL-friendly encoding of GUIDs for share links: the 128 bits of a GUID written in
 * Base58 (the Bitcoin alphabet, which has no `0`, `O`, `I` or `l` and no punctuation).
 *
 * Output is always {@link SHORT_GUID_LENGTH} characters, left-padded with the zero digit `1`, so
 * every GUID has exactly one short form and the length alone tells the two formats apart.
 */

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE = BigInt(ALPHABET.length);
const MAX = 1n << 128n;

/** Length of every encoded GUID. 58^22 is the smallest power of 58 above 2^128. */
export const SHORT_GUID_LENGTH = 22;

const GUID_RE = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/**
 * Encodes a GUID (`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`, any case) as a 22 character Base58
 * string.
 *
 * @throws {Error} If `guid` is not a GUID
 */
export function encodeShortGuid(guid: string): string {
  if (!GUID_RE.test(guid)) throw new Error(`Not a GUID: ${guid}`);

  let value = BigInt(`0x${guid.replaceAll('-', '')}`);
  let out = '';
  while (value > 0n) {
    out = ALPHABET[Number(value % BASE)] + out;
    value /= BASE;
  }
  return out.padStart(SHORT_GUID_LENGTH, ALPHABET[0]);
}

/**
 * Decodes a string produced by {@link encodeShortGuid} back to a lowercase, dashed GUID.
 *
 * @returns The GUID, or `null` when `short` is not a valid encoding
 */
export function decodeShortGuid(short: string): string | null {
  if (short.length !== SHORT_GUID_LENGTH) return null;

  let value = 0n;
  for (const char of short) {
    const digit = ALPHABET.indexOf(char);
    if (digit === -1) return null;
    value = value * BASE + BigInt(digit);
  }
  if (value >= MAX) return null;

  const hex = value.toString(16).padStart(32, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
