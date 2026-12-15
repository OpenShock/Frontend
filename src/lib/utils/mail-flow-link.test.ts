import { describe, expect, it } from 'vitest';
import { parseMailFlowFragment } from './mail-flow-link';

const ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('parseMailFlowFragment', () => {
  it('reads the id and code a mail link carries', () => {
    expect(parseMailFlowFragment(`#id=${ID}&code=ABCD-1234`)).toEqual({
      id: ID,
      code: 'ABCD-1234',
    });
  });

  it('accepts a code typed in lowercase or without the dash', () => {
    expect(parseMailFlowFragment(`#id=${ID.toUpperCase()}&code=abcd1234`)).toEqual({
      id: ID,
      code: 'ABCD-1234',
    });
  });

  it.each([
    '',
    '#',
    `#id=${ID}`,
    '#code=ABCD-1234',
    `#id=nope&code=ABCD-1234`,
    `#id=${ID}&code=ABC`,
  ])('ignores %s', (hash) => {
    expect(parseMailFlowFragment(hash)).toBeNull();
  });
});
