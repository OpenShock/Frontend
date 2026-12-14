// Mirrors ApiHardLimits.AvatarUploadMaxBytes
export const AVATAR_MAX_BYTES = 10 * 1024 * 1024;
// Mirrors ApiHardLimits.AvatarUploadMaxDimension
export const AVATAR_MAX_DIMENSION = 4096;
// Mirrors ApiHardLimits.AvatarSize
export const AVATAR_SIZE = 512;
export const AVATAR_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp';
export const AVATAR_MAX_ZOOM = 4;

export type AvatarImageFormat = 'png' | 'jpeg' | 'gif' | 'webp';

/** A square region of an image, in source pixels. */
export interface CropRect {
  x: number;
  y: number;
  size: number;
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function u32be(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function u32le(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Identifies the format from the file's leading bytes, since the reported MIME type follows the file name. */
export function sniffImageFormat(bytes: Uint8Array): AvatarImageFormat | null {
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (bytes.length >= 6) {
    const magic = ascii(bytes, 0, 6);
    if (magic === 'GIF87a' || magic === 'GIF89a') return 'gif';
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return 'webp';
  }
  return null;
}

function pngFrameCount(bytes: Uint8Array): number {
  let pos = 8;
  while (pos + 12 <= bytes.length) {
    const length = u32be(bytes, pos);
    const type = ascii(bytes, pos + 4, 4);
    // acTL must come before the first IDAT, so reaching IDAT means a still image.
    if (type === 'IDAT') return 1;
    if (type === 'acTL' && pos + 12 <= bytes.length) return u32be(bytes, pos + 8);
    pos += 12 + length;
  }
  return 1;
}

function gifFrameCount(bytes: Uint8Array): number {
  const skipColorTable = (packed: number) => {
    if (packed & 0x80) pos += 3 * (1 << ((packed & 0x07) + 1));
  };
  const skipSubBlocks = () => {
    while (pos < bytes.length) {
      const size = bytes[pos++];
      if (size === 0) return;
      pos += size;
    }
  };

  let frames = 0;
  let pos = 13;
  if (bytes.length < pos) return frames;
  skipColorTable(bytes[10]);

  while (pos < bytes.length) {
    const block = bytes[pos++];
    if (block === 0x21) {
      pos++; // extension label
      skipSubBlocks();
    } else if (block === 0x2c) {
      frames++;
      const packed = bytes[pos + 8];
      pos += 9;
      skipColorTable(packed);
      pos++; // LZW minimum code size
      skipSubBlocks();
    } else {
      // 0x3b is the trailer, anything else is not a block this walker knows.
      break;
    }
  }
  return frames;
}

function webpFrameCount(bytes: Uint8Array): number {
  let frames = 0;
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    if (ascii(bytes, pos, 4) === 'ANMF') frames++;
    const size = u32le(bytes, pos + 4);
    // Chunks are padded to an even length.
    pos += 8 + size + (size & 1);
  }
  return Math.max(frames, 1);
}

/** Whether the image has more than one frame. */
export function isAnimatedImage(bytes: Uint8Array, format: AvatarImageFormat): boolean {
  switch (format) {
    case 'png':
      return pngFrameCount(bytes) > 1;
    case 'gif':
      return gifFrameCount(bytes) > 1;
    case 'webp':
      return webpFrameCount(bytes) > 1;
    case 'jpeg':
      return false;
  }
}

/** Moves the crop back inside a `width` by `height` image. */
export function clampCrop(width: number, height: number, crop: CropRect): CropRect {
  const size = Math.min(crop.size, width, height);
  return {
    size,
    x: Math.min(Math.max(crop.x, 0), width - size),
    y: Math.min(Math.max(crop.y, 0), height - size),
  };
}

/** The largest centered square, which is what the API crops to on its own. */
export function centeredCrop(width: number, height: number): CropRect {
  const size = Math.min(width, height);
  return { size, x: (width - size) / 2, y: (height - size) / 2 };
}

export function cropZoom(width: number, height: number, crop: CropRect): number {
  return Math.min(width, height) / crop.size;
}

/** Resizes the crop to the given zoom level, keeping its center where the image allows. */
export function zoomCrop(width: number, height: number, crop: CropRect, zoom: number): CropRect {
  const clamped = Math.min(Math.max(zoom, 1), AVATAR_MAX_ZOOM);
  const size = Math.min(width, height) / clamped;
  return clampCrop(width, height, {
    size,
    x: crop.x + (crop.size - size) / 2,
    y: crop.y + (crop.size - size) / 2,
  });
}

/** Moves the crop by a distance in source pixels. */
export function panCrop(
  width: number,
  height: number,
  crop: CropRect,
  dx: number,
  dy: number
): CropRect {
  return clampCrop(width, height, { size: crop.size, x: crop.x + dx, y: crop.y + dy });
}

/** Draws the cropped region to a PNG, scaled down to at most `maxSize` pixels a side. */
export function renderCrop(
  image: CanvasImageSource,
  crop: CropRect,
  maxSize = AVATAR_SIZE
): Promise<Blob> {
  const side = Math.max(1, Math.min(Math.round(crop.size), maxSize));
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Canvas 2D context is unavailable'));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, crop.x, crop.y, crop.size, crop.size, 0, 0, side, side);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the cropped image'))),
      'image/png'
    );
  });
}
