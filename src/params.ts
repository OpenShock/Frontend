import { defineParams } from '@sveltejs/kit/params';
import { decodeShortGuid } from './lib/utils/short-guid.ts';

function matchGuid(param: string) {
  return /^[\dA-F]{8}-[\dA-F]{4}-[47][\dA-F]{3}-[89AB][\dA-F]{3}-[\dA-F]{12}$/i.test(param);
}

function matchInteger(param: string) {
  return /^\d+$/.test(param);
}

export const params = defineParams({
  guid: (param) => (matchGuid(param) ? param : undefined),
  integer: (param) => (matchInteger(param) ? param : undefined),
  /**
   * A GUID, or its 22 character Base58 form from share links. Either way the route receives the
   * GUID, so old full-length links keep working.
   */
  shortGuid: (param) => {
    if (matchGuid(param)) return param;
    const guid = decodeShortGuid(param);
    return guid !== null && matchGuid(guid) ? guid : undefined;
  },
});
