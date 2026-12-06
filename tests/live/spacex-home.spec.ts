/**
 * @site Navigation Context
 * -----------------------------------------------
 * Source of truth: navigation/contexts/spacex-home.ts
 * Application: SpaceX public homepage
 * Entry URL:   https://www.spacex.com/
 * Key regions: primary navigation (banner → navigation), footer (contentinfo)
 * Dynamic:     hero/section videos, launch countdowns, featured campaign media
 * ARIA:        banner tree + contentinfo tree, plus the landmark list
 * Gate:        LIVE_SITE=1 (project live-chromium). Not part of the TodoMVC run.
 * -----------------------------------------------
 */
import { expect, test } from '@playwright/test';
import { spacexHome } from '../../navigation/contexts/spacex-home';
import { blankImage, cloneImage, paint } from '../../navigation/image';
import {
  collectRegionBoxes,
  expectAriaSnapshots,
  expectKeyRegionScreenshots,
  expectLandmarks,
  openNavigationPage,
} from '../../navigation/run';
import { formatTriageJson, formatTriageMarkdown, triageImage } from '../../navigation/triage';

const BLACK: [number, number, number, number] = [0, 0, 0, 255];

test.describe('SpaceX home navigation context', () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ page }) => {
    await openNavigationPage(page, spacexHome);
  });

  test('landmarks and ARIA snapshot follow the context', async ({ page }) => {
    await expectLandmarks(page, spacexHome);
    await expectAriaSnapshots(page, spacexHome);
  });

  test('key regions are screenshotted and live boxes separate a nav pixel from the hero', async ({ page }, testInfo) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    const boxes = await collectRegionBoxes(page, spacexHome);
    const nav = boxes.find((box) => box.id === 'primary-nav');
    expect(nav, 'primary-nav box').toBeTruthy();
    const navPoint = {
      x: nav!.box.x + Math.min(8, nav!.box.width - 1),
      y: nav!.box.y + Math.min(8, nav!.box.height - 1),
    };
    const heroPoint = { x: 640, y: 400 };
    const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
    const expected = blankImage(viewport.width, viewport.height);
    const actual = cloneImage(expected);
    paint(actual, navPoint.x, navPoint.y, BLACK);
    paint(actual, heroPoint.x, heroPoint.y, BLACK);

    const report = triageImage({
      kind: 'sample',
      pageId: spacexHome.id,
      pageUrl: spacexHome.url,
      screenshot: 'spacex-home-live-boxes.png',
      expected,
      actual,
      regions: boxes,
    });
    await testInfo.attach('navigation-triage.sample.md', {
      body: Buffer.from(formatTriageMarkdown(report)),
      contentType: 'text/markdown',
    });
    await testInfo.attach('navigation-triage.sample.json', {
      body: Buffer.from(formatTriageJson(report)),
      contentType: 'application/json',
    });

    const described = boxes.map((box) => `${box.kind}:${box.id} ${box.box.x},${box.box.y} ${box.box.width}×${box.box.height}`).join('\n');
    expect(report.buckets.key.pixels, described).toBe(1);
    expect(report.buckets.dynamic.pixels, described).toBe(1);
    expect(report.verdict).toBe('likely-regression');

    await expectKeyRegionScreenshots(page, spacexHome, testInfo);
  });
});
