import fs from 'fs';
import { PNG } from 'pngjs';

export type RgbaImage = {
  width: number;
  height: number;
  data: Buffer;
};

export function blankImage(
  width: number,
  height: number,
  rgba: [number, number, number, number] = [255, 255, 255, 255],
): RgbaImage {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0];
    data[i + 1] = rgba[1];
    data[i + 2] = rgba[2];
    data[i + 3] = rgba[3];
  }
  return { width, height, data };
}

export function cloneImage(image: RgbaImage): RgbaImage {
  return { width: image.width, height: image.height, data: Buffer.from(image.data) };
}

export function paint(
  image: RgbaImage,
  x: number,
  y: number,
  rgba: [number, number, number, number],
): void {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
    throw new Error(`Pixel ${x},${y} is outside ${image.width}×${image.height}`);
  }
  const i = (y * image.width + x) * 4;
  image.data[i] = rgba[0];
  image.data[i + 1] = rgba[1];
  image.data[i + 2] = rgba[2];
  image.data[i + 3] = rgba[3];
}

export function readPng(file: string): RgbaImage {
  const png = PNG.sync.read(fs.readFileSync(file));
  return { width: png.width, height: png.height, data: Buffer.from(png.data) };
}
