import fs from 'fs';
import { PNG } from 'pngjs';
import type { Box } from './types';
import type { RgbaImage } from './image';

export function decodePng(buffer: Buffer): RgbaImage {
  const png = PNG.sync.read(buffer);
  return { width: png.width, height: png.height, data: Buffer.from(png.data) };
}

export function encodePng(image: RgbaImage): Buffer {
  const png = new PNG({ width: image.width, height: image.height });
  image.data.copy(png.data);
  return PNG.sync.write(png);
}

/** Crop, then a red overlay of pixels that differ. Used as report thumbnails. */
export function writeTrio(
  expected: RgbaImage,
  actual: RgbaImage,
  box: Box,
  paths: { before: string; after: string; diff: string },
): void {
  const crop = padBox(box, expected.width, expected.height, 16);
  fs.writeFileSync(paths.before, encodePng(cropImage(expected, crop)));
  fs.writeFileSync(paths.after, encodePng(cropImage(actual, crop)));
  fs.writeFileSync(paths.diff, encodePng(diffImage(expected, actual, crop)));
}

function padBox(box: Box, width: number, height: number, pad: number): Box {
  const x = Math.max(0, Math.floor(box.x) - pad);
  const y = Math.max(0, Math.floor(box.y) - pad);
  const right = Math.min(width, Math.ceil(box.x + box.width) + pad);
  const bottom = Math.min(height, Math.ceil(box.y + box.height) + pad);
  if (right <= x || bottom <= y) {
    throw new Error(`Region box ${box.x},${box.y} ${box.width}×${box.height} is outside the ${width}×${height} image`);
  }
  return { x, y, width: right - x, height: bottom - y };
}

function cropImage(image: RgbaImage, box: Box): RgbaImage {
  const data = Buffer.alloc(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    const src = ((box.y + y) * image.width + box.x) * 4;
    image.data.copy(data, y * box.width * 4, src, src + box.width * 4);
  }
  return { width: box.width, height: box.height, data };
}

function diffImage(expected: RgbaImage, actual: RgbaImage, box: Box): RgbaImage {
  const data = Buffer.alloc(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const sx = box.x + x;
      const sy = box.y + y;
      const ei = (sy * expected.width + sx) * 4;
      const ai = sy < actual.height && sx < actual.width ? (sy * actual.width + sx) * 4 : -1;
      const di = (y * box.width + x) * 4;
      const changed =
        ai < 0 ||
        Math.abs(expected.data[ei] - actual.data[ai]) > 24 ||
        Math.abs(expected.data[ei + 1] - actual.data[ai + 1]) > 24 ||
        Math.abs(expected.data[ei + 2] - actual.data[ai + 2]) > 24;
      if (changed) {
        data[di] = 196;
        data[di + 1] = 32;
        data[di + 2] = 32;
        data[di + 3] = 255;
      } else {
        data[di] = expected.data[ei];
        data[di + 1] = expected.data[ei + 1];
        data[di + 2] = expected.data[ei + 2];
        data[di + 3] = 255;
      }
    }
  }
  return { width: box.width, height: box.height, data };
}
