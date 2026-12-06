import fs from 'fs';
import path from 'path';
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { area, containsBox, intersects, roundBox, translateBox } from './boxes';
import { readPng } from './image';
import { resolveLocator } from './locators';
import { CHANGED_PIXEL_TOLERANCE, TRIAGE_RULE, formatTriageJson, formatTriageMarkdown, triageImage } from './triage';
import type { Box, NavigationContext, RegionBox, RegionSpec, TriageReport } from './types';

/** Same mask colour as the TodoMVC dynamic-row example. */
export const MASK_COLOR = '#FF00FF';

/**
 * Open the context URL and settle the page enough for a repeatable capture:
 * reduced motion, DOM ready, a bounded network-idle wait, and web fonts.
 */
export async function openNavigationPage(page: Page, context: NavigationContext): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const response = await page.goto(context.url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  if (response && response.status() >= 400) {
    throw new Error(`Navigation context ${context.id} failed to open ${context.url}: HTTP ${response.status()}`);
  }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {
    // Analytics keep some sites from ever going idle. Fonts and the landmarks
    // below are the real readiness signal.
  });
  await page.evaluate(async () => {
    if (document.fonts) await document.fonts.ready;
  });
}

export async function expectLandmarks(page: Page, context: NavigationContext): Promise<void> {
  for (const landmark of context.landmarks) {
    const locator = resolveLocator(page, {
      by: 'role',
      role: landmark.role,
      name: landmark.name,
      within: landmark.within,
    });
    await expect(locator, landmark.description).toHaveCount(1);
    if (landmark.visible !== false) {
      await expect(locator, landmark.description).toBeVisible();
    }
  }
}

export async function expectAriaSnapshots(page: Page, context: NavigationContext): Promise<void> {
  for (const aria of context.ariaSnapshots) {
    const locator = resolveLocator(page, aria.target);
    await expect(locator, aria.description).toMatchAriaSnapshot(aria.snapshot);
  }
}

/** Every key and dynamic region that currently has a box, in viewport coordinates. */
export async function collectRegionBoxes(page: Page, context: NavigationContext): Promise<RegionBox[]> {
  const boxes: RegionBox[] = [];
  const groups: Array<{ regions: RegionSpec[]; kind: 'key' | 'dynamic' }> = [
    { regions: context.keyRegions, kind: 'key' },
    { regions: context.dynamicRegions, kind: 'dynamic' },
  ];
  for (const group of groups) {
    for (const region of group.regions) {
      const locator = resolveLocator(page, region.locator);
      const count = await locator.count();
      for (let i = 0; i < count; i++) {
        const raw = await locator.nth(i).boundingBox();
        if (!raw) continue;
        boxes.push({
          id: count === 1 ? region.id : `${region.id}[${i}]`,
          kind: group.kind,
          description: region.description,
          reason: region.reason,
          mask: group.kind === 'dynamic' ? region.mask !== false : false,
          box: roundBox(raw),
        });
      }
    }
  }
  return boxes;
}

/**
 * Screenshot each key region. Dynamic regions are masked when they overlap
 * the region and do not swallow it. On failure, attach a triage report that
 * says whether the changed pixels hit a key region, a dynamic region, or neither.
 */
export async function expectKeyRegionScreenshots(
  page: Page,
  context: NavigationContext,
  testInfo: TestInfo,
  options?: { suffix?: string },
): Promise<void> {
  const stylePath = resolveStylePath(context);
  for (const region of context.keyRegions) {
    const target = resolveLocator(page, region.locator);
    await target.scrollIntoViewIfNeeded();
    await expect(target, region.description).toBeVisible();
    const raw = await target.boundingBox();
    if (!raw) throw new Error(`Key region "${region.id}" has no box`);
    const targetBox = roundBox(raw);
    const masks = await maskLocators(page, context, targetBox);
    const dynamicBoxes = (await collectRegionBoxes(page, context)).filter((box) => box.kind === 'dynamic');
    const screenshot = `${context.id}-${region.id}${options?.suffix ?? ''}.png`;
    try {
      await expect(target).toHaveScreenshot(screenshot, {
        ...(masks.length ? { mask: masks } : {}),
        ...(stylePath ? { stylePath } : {}),
        maskColor: MASK_COLOR,
        animations: 'disabled',
        caret: 'hide',
      });
    } catch (error) {
      const report = triageScreenshotFailure({
        testInfo,
        context,
        region,
        screenshot,
        origin: targetBox,
        dynamicBoxes,
      });
      await attachTriage(testInfo, report);
      throw error;
    }
  }
}

export async function attachTriage(testInfo: TestInfo, report: TriageReport): Promise<void> {
  await testInfo.attach('navigation-triage.md', {
    body: Buffer.from(formatTriageMarkdown(report)),
    contentType: 'text/markdown',
  });
  await testInfo.attach('navigation-triage.json', {
    body: Buffer.from(formatTriageJson(report)),
    contentType: 'application/json',
  });
}

export function findScreenshotPair(
  outputDir: string,
  screenshotName: string,
): { actual?: string; expected?: string } {
  const stem = screenshotName.replace(/\.png$/i, '');
  const files: string[] = [];
  walk(outputDir, files);
  const pick = (suffix: string) =>
    files
      .filter((file) => path.basename(file) === `${stem}${suffix}.png`)
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  return { actual: pick('-actual'), expected: pick('-expected') };
}

function triageScreenshotFailure(options: {
  testInfo: TestInfo;
  context: NavigationContext;
  region: RegionSpec;
  screenshot: string;
  origin: Box;
  dynamicBoxes: RegionBox[];
}): TriageReport {
  const { testInfo, context, region, screenshot, origin, dynamicBoxes } = options;
  const pair = findScreenshotPair(testInfo.outputDir, screenshot);
  if (!pair.actual || !pair.expected) {
    return {
      kind: 'failure',
      verdict: 'needs-review',
      summary: `The screenshot failed but ${screenshot} actual/expected PNGs were not found under the test output. Review the Playwright diff attachments.`,
      pageId: context.id,
      pageUrl: context.url,
      screenshot,
      changedPixels: 0,
      tolerance: CHANGED_PIXEL_TOLERANCE,
      imageSize: { width: 0, height: 0 },
      buckets: {
        key: { pixels: 0, regions: [] },
        dynamic: { pixels: 0, regions: [] },
        undeclared: { pixels: 0 },
      },
      regions: [],
      rule: TRIAGE_RULE,
    };
  }

  const expected = readPng(pair.expected);
  const actual = readPng(pair.actual);
  const width = Math.max(expected.width, actual.width);
  const height = Math.max(expected.height, actual.height);
  const image: Box = { x: 0, y: 0, width, height };
  const translated = dynamicBoxes
    .map((box) => ({ ...box, box: translateBox(box.box, origin) }))
    .filter((box) => intersects(box.box, image));

  return triageImage({
    kind: 'failure',
    pageId: context.id,
    pageUrl: context.url,
    screenshot,
    expected,
    actual,
    regions: [
      {
        id: region.id,
        kind: 'key',
        description: region.description,
        mask: false,
        box: image,
      },
      ...translated,
    ],
  });
}

async function maskLocators(page: Page, context: NavigationContext, targetBox: Box): Promise<Locator[]> {
  const masks: Locator[] = [];
  for (const region of context.dynamicRegions) {
    if (region.mask === false) continue;
    const locator = resolveLocator(page, region.locator);
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const raw = await locator.nth(i).boundingBox();
      if (!raw) continue;
      const box = roundBox(raw);
      if (!intersects(box, targetBox)) continue;
      // A backdrop that contains the whole key region would erase it.
      if (area(box) >= area(targetBox) && containsBox(box, targetBox)) continue;
      masks.push(locator.nth(i));
    }
  }
  return masks;
}

function resolveStylePath(context: NavigationContext): string | undefined {
  if (!context.stabilizeCssPath) return undefined;
  const file = path.resolve(process.cwd(), context.stabilizeCssPath);
  if (!fs.existsSync(file)) {
    throw new Error(`Navigation context ${context.id} stabilizeCssPath does not exist: ${file}`);
  }
  return file;
}

function walk(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
}
