import { describe, expect, it } from 'vitest';
import {
  AVATAR_MAX_ZOOM,
  centeredCrop,
  clampCrop,
  cropZoom,
  isAnimatedImage,
  panCrop,
  sniffImageFormat,
  zoomCrop,
} from './avatar-image';

const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const pngChunk = (type: string, data: number[]) => [
  ...be32(data.length),
  ...text(type),
  ...data,
  ...be32(0),
];
const png = (...chunks: number[][]) =>
  new Uint8Array([...PNG_SIGNATURE, ...pngChunk('IHDR', new Array(13).fill(0)), ...chunks.flat()]);

// One frame: image descriptor without a local color table, LZW code size, one data sub-block.
const gifFrame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, 0x02, 0x02, 0x4c, 0x01, 0x00];
// Graphic control extension, as written before each frame of an animation.
const gifGce = [0x21, 0xf9, 0x04, 0, 0, 0, 0, 0x00];
const gif = (...blocks: number[][]) =>
  new Uint8Array([
    ...text('GIF89a'),
    // Logical screen descriptor with a 2-entry global color table.
    ...[1, 0, 1, 0, 0x80, 0, 0],
    ...[0, 0, 0, 255, 255, 255],
    ...blocks.flat(),
    0x3b,
  ]);

const webpChunk = (type: string, data: number[]) => [
  ...text(type),
  ...le32(data.length),
  ...data,
  ...(data.length & 1 ? [0] : []),
];
const webp = (...chunks: number[][]) => {
  const body = [...text('WEBP'), ...chunks.flat()];
  return new Uint8Array([...text('RIFF'), ...le32(body.length), ...body]);
};

describe('sniffImageFormat', () => {
  it.each([
    ['png', png()],
    ['jpeg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0])],
    ['gif', gif(gifFrame)],
    ['webp', webp(webpChunk('VP8 ', [1, 2, 3]))],
  ] as const)('recognizes %s', (format, bytes) => {
    expect(sniffImageFormat(bytes)).toBe(format);
  });

  it('rejects other content', () => {
    expect(sniffImageFormat(new Uint8Array(text('<svg xmlns="x"></svg>')))).toBeNull();
    expect(sniffImageFormat(new Uint8Array())).toBeNull();
    // A RIFF container that is not WebP.
    expect(sniffImageFormat(new Uint8Array([...text('RIFF'), 0, 0, 0, 0, ...text('WAVE')]))).toBe(
      null
    );
  });
});

describe('isAnimatedImage', () => {
  it('treats a PNG without acTL as a still', () => {
    expect(isAnimatedImage(png(pngChunk('IDAT', [1, 2])), 'png')).toBe(false);
  });

  it('reads the frame count of an animated PNG', () => {
    const actl = (frames: number) => pngChunk('acTL', [...be32(frames), ...be32(0)]);
    expect(isAnimatedImage(png(actl(3), pngChunk('IDAT', [1])), 'png')).toBe(true);
    expect(isAnimatedImage(png(actl(1), pngChunk('IDAT', [1])), 'png')).toBe(false);
  });

  it('ignores an acTL after the image data', () => {
    const late = png(pngChunk('IDAT', [1]), pngChunk('acTL', [...be32(3), ...be32(0)]));
    expect(isAnimatedImage(late, 'png')).toBe(false);
  });

  it('counts GIF frames', () => {
    expect(isAnimatedImage(gif(gifFrame), 'gif')).toBe(false);
    expect(isAnimatedImage(gif(gifGce, gifFrame), 'gif')).toBe(false);
    expect(isAnimatedImage(gif(gifGce, gifFrame, gifGce, gifFrame), 'gif')).toBe(true);
  });

  it('skips a local color table when counting GIF frames', () => {
    const withLocalTable = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x80, 0x2c, 0x2c, 0x2c, 0x2c, 0x2c, 0x2c];
    const frame = [...withLocalTable, 0x02, 0x02, 0x4c, 0x01, 0x00];
    expect(isAnimatedImage(gif(frame), 'gif')).toBe(false);
  });

  it('survives a truncated GIF', () => {
    expect(isAnimatedImage(new Uint8Array(text('GIF89a')), 'gif')).toBe(false);
    expect(isAnimatedImage(gif(gifFrame).subarray(0, 25), 'gif')).toBe(false);
  });

  it('counts WebP animation frames', () => {
    const vp8x = webpChunk('VP8X', new Array(10).fill(0));
    const anmf = webpChunk('ANMF', [1, 2, 3]);
    expect(isAnimatedImage(webp(webpChunk('VP8 ', [1, 2, 3])), 'webp')).toBe(false);
    expect(isAnimatedImage(webp(vp8x, anmf), 'webp')).toBe(false);
    expect(isAnimatedImage(webp(vp8x, anmf, anmf), 'webp')).toBe(true);
  });

  it('never calls a JPEG animated', () => {
    expect(isAnimatedImage(new Uint8Array([0xff, 0xd8, 0xff]), 'jpeg')).toBe(false);
  });
});

describe('crop math', () => {
  it('centers the largest square', () => {
    expect(centeredCrop(400, 200)).toEqual({ size: 200, x: 100, y: 0 });
    expect(centeredCrop(200, 400)).toEqual({ size: 200, x: 0, y: 100 });
  });

  it('clamps a crop into the image', () => {
    expect(clampCrop(400, 200, { size: 100, x: -5, y: 150 })).toEqual({ size: 100, x: 0, y: 100 });
    expect(clampCrop(400, 200, { size: 300, x: 350, y: 0 })).toEqual({ size: 200, x: 200, y: 0 });
  });

  it('zooms around the crop center', () => {
    const zoomed = zoomCrop(400, 200, centeredCrop(400, 200), 2);
    expect(zoomed).toEqual({ size: 100, x: 150, y: 50 });
    expect(cropZoom(400, 200, zoomed)).toBe(2);
  });

  it('keeps the crop inside the image when zooming out near an edge', () => {
    const corner = { size: 100, x: 300, y: 100 };
    expect(zoomCrop(400, 200, corner, 1)).toEqual({ size: 200, x: 200, y: 0 });
  });

  it('limits the zoom range', () => {
    const start = centeredCrop(400, 400);
    expect(zoomCrop(400, 400, start, 0.5).size).toBe(400);
    expect(zoomCrop(400, 400, start, 100).size).toBe(400 / AVATAR_MAX_ZOOM);
  });

  it('pans within the image', () => {
    const start = { size: 100, x: 150, y: 50 };
    expect(panCrop(400, 200, start, 20, -10)).toEqual({ size: 100, x: 170, y: 40 });
    expect(panCrop(400, 200, start, 1000, 1000)).toEqual({ size: 100, x: 300, y: 100 });
  });
});
