import { describe, expect, it } from 'vitest';
import { buildDiscordComponentEmbed } from './metadata';

const PREFIX = '<script id="discord:component-embed" type="application/json">';
const SUFFIX = '</script>';

function meta(overrides: { title?: string; description?: string } = {}) {
  return {
    type: 'profile' as const,
    title: overrides.title ?? 'Alice',
    description: overrides.description ?? 'Hello there',
    image: { src: 'https://example.com/avatar.png', alt: "Alice's avatar" },
    url: 'https://example.com/u/alice',
    username: 'Alice',
  };
}

function payloadOf(tag: string | undefined) {
  expect(tag).toBeDefined();
  expect(tag!.startsWith(PREFIX)).toBe(true);
  expect(tag!.endsWith(SUFFIX)).toBe(true);
  const json = tag!.slice(PREFIX.length, -SUFFIX.length);
  return { json, payload: JSON.parse(json) };
}

describe('buildDiscordComponentEmbed', () => {
  it('builds a single container with the title, image and a link button', () => {
    const { payload } = payloadOf(buildDiscordComponentEmbed(meta(), 'OpenShock'));
    const container = payload.component;
    expect(container.type).toBe(17);
    expect(container.accent_color).toBe(0xe14a6d);

    const [section, , row] = container.components;
    expect(section.components[0].content).toBe('# Alice\nHello there');
    expect(section.accessory.media.url).toBe('https://example.com/avatar.png');
    expect(row.components[0]).toMatchObject({
      type: 2,
      style: 5,
      url: 'https://example.com/u/alice',
    });
  });

  it('cannot close the script tag from user text', () => {
    const { json } = payloadOf(
      buildDiscordComponentEmbed(
        meta({ description: '</script><img src=x onerror=alert(1)>' }),
        'OpenShock'
      )
    );
    expect(json).not.toContain('<');
  });

  it('escapes markdown and mentions in user text', () => {
    const { payload } = payloadOf(
      buildDiscordComponentEmbed(
        meta({ title: '**[x](https://evil)**', description: '@everyone' }),
        'OpenShock'
      )
    );
    const content: string = payload.component.components[0].components[0].content;
    expect(content).toBe('# \\*\\*\\[x\\]\\(https\\://evil\\)\\*\\*\n@​everyone');
  });

  it('gives up when the payload is over Discord’s size limit', () => {
    expect(buildDiscordComponentEmbed(meta({ description: 'x'.repeat(4000) }), 'OpenShock')).toBe(
      undefined
    );
  });
});
