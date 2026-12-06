import fs from 'fs';
import os from 'os';
import path from 'path';
import { PNG } from 'pngjs';
import { test, expect } from '@playwright/test';
import { spacexHome } from '../navigation/contexts/spacex-home';
import { todomvc } from '../navigation/contexts/todomvc';
import { blankImage, cloneImage, paint, readPng } from '../navigation/image';
import { expectKeyRegionScreenshots, findScreenshotPair } from '../navigation/run';
import { formatTriageJson, formatTriageMarkdown, triageImage } from '../navigation/triage';
import type { NavigationContext, RegionBox, TriageReport } from '../navigation/types';
import { validateNavigationContext } from '../navigation/validate';

const BLACK: [number, number, number, number] = [0, 0, 0, 255];

test.beforeEach(({ }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Pure checks run once');
});

test('navigation contexts name key regions, dynamic reasons, and an ARIA contract', () => {
  for (const context of [todomvc, spacexHome]) {
    validateNavigationContext(context);
    expect(context.url).toMatch(/^https:\/\//);
    expect(context.keyRegions.length).toBeGreaterThan(0);
    for (const region of context.dynamicRegions) {
      expect(region.reason.trim().length, region.id).toBeGreaterThan(0);
    }
    expect(context.ariaSnapshots.length + context.landmarks.length).toBeGreaterThan(0);
  }
  expect(spacexHome.stabilizeCssPath && fs.existsSync(spacexHome.stabilizeCssPath)).toBe(true);
});

test('classifies a mixed diff as a regression and still lists noise and undeclared pixels', ({}, testInfo) => {
  const report = mixedSample();
  expect(report.verdict).toBe('likely-regression');
  expect(report.buckets.key.pixels).toBe(1);
  expect(report.buckets.dynamic.pixels).toBe(1);
  expect(report.buckets.undeclared.pixels).toBe(1);
  expect(report.summary).toContain('primary-nav');
  expect(report.summary).toContain('launch-countdown');
  expect(report.summary).toContain('real regression');
  expect(report.summary).toContain('likely noise');
  expect(report.summary).toContain('needs a look');

  const markdown = formatTriageMarkdown(report);
  const json = formatTriageJson(report);
  const mdPath = path.join(__dirname, '../docs/navigation-triage.sample.md');
  const jsonPath = path.join(__dirname, '../docs/navigation-triage.sample.json');
  if (process.env.WRITE_TRIAGE_SAMPLE === '1') {
    fs.writeFileSync(mdPath, markdown);
    fs.writeFileSync(jsonPath, json);
  }
  expect(fs.readFileSync(mdPath, 'utf8')).toBe(markdown);
  expect(fs.readFileSync(jsonPath, 'utf8')).toBe(json);
  return attachSample(testInfo, report);
});

test('a countdown pixel on its own is likely noise', () => {
  const report = diffAt([[1, 1]]);
  expect(report.verdict).toBe('likely-noise');
  expect(report.buckets.dynamic.pixels).toBe(1);
  expect(report.buckets.key.pixels).toBe(0);
  expect(report.buckets.undeclared.pixels).toBe(0);
});

test('an undeclared pixel needs review', () => {
  const report = diffAt([[2, 9]]);
  expect(report.verdict).toBe('needs-review');
  expect(report.buckets.undeclared.pixels).toBe(1);
});

test('identical images are no-diff', () => {
  const image = blankImage(20, 10);
  const report = triageImage({
    kind: 'sample',
    pageId: 'spacex-home',
    pageUrl: 'https://www.spacex.com/',
    screenshot: 'spacex-home-viewport.png',
    expected: image,
    actual: cloneImage(image),
    regions: sampleRegions(),
  });
  expect(report.verdict).toBe('no-diff');
  expect(report.changedPixels).toBe(0);
});

test('channel tolerance ignores anti-alias speckle and keeps a real change', () => {
  const expected = blankImage(2, 1, BLACK);
  const actual = cloneImage(expected);
  paint(actual, 0, 0, [10, 0, 0, 255]);
  paint(actual, 1, 0, [0, 25, 0, 255]);
  const report = triageImage({
    pageId: 'spacex-home',
    pageUrl: 'https://www.spacex.com/',
    screenshot: 'tolerance.png',
    expected,
    actual,
    regions: [
      {
        id: 'primary-nav',
        kind: 'key',
        description: 'Primary navigation bar',
        mask: false,
        box: { x: 0, y: 0, width: 2, height: 1 },
      },
    ],
  });
  expect(report.changedPixels).toBe(1);
  expect(report.verdict).toBe('likely-regression');
});

test('an unmasked backdrop does not steal a key region of the same size', () => {
  const expected = blankImage(4, 4);
  const actual = cloneImage(expected);
  paint(actual, 1, 1, BLACK);
  const full = { x: 0, y: 0, width: 4, height: 4 };
  const report = triageImage({
    pageId: 'spacex-home',
    pageUrl: 'https://www.spacex.com/',
    screenshot: 'tie.png',
    expected,
    actual,
    regions: [
      { id: 'hero-video', kind: 'dynamic', description: 'Video', reason: 'frames', mask: false, box: full },
      { id: 'primary-nav', kind: 'key', description: 'Nav', mask: false, box: full },
    ],
  });
  expect(report.buckets.key.pixels).toBe(1);
  expect(report.buckets.dynamic.pixels).toBe(0);
  expect(report.verdict).toBe('likely-regression');
});

test('a mask that covers the whole key region is noise', () => {
  const expected = blankImage(4, 4);
  const actual = cloneImage(expected);
  paint(actual, 1, 1, BLACK);
  const full = { x: 0, y: 0, width: 4, height: 4 };
  const report = triageImage({
    pageId: 'spacex-home',
    pageUrl: 'https://www.spacex.com/',
    screenshot: 'masked-all.png',
    expected,
    actual,
    regions: [
      { id: 'primary-nav', kind: 'key', description: 'Nav', mask: false, box: full },
      {
        id: 'launch-countdown',
        kind: 'dynamic',
        description: 'Clock',
        reason: 'ticks',
        mask: true,
        box: full,
      },
    ],
  });
  expect(report.verdict).toBe('likely-noise');
  expect(report.buckets.dynamic.pixels).toBe(1);
});

test('a size change outside declared regions needs review', () => {
  const expected = blankImage(4, 2);
  const actual = blankImage(6, 2);
  const report = triageImage({
    pageId: 'spacex-home',
    pageUrl: 'https://www.spacex.com/',
    screenshot: 'grown.png',
    expected,
    actual,
    regions: [
      {
        id: 'primary-nav',
        kind: 'key',
        description: 'Nav',
        mask: false,
        box: { x: 0, y: 0, width: 4, height: 2 },
      },
    ],
  });
  expect(report.sizeMismatch?.actual.width).toBe(6);
  expect(report.buckets.undeclared.pixels).toBeGreaterThan(0);
  expect(report.verdict).toBe('needs-review');
});

test('reads PNG files and finds Playwright actual/expected names', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-'));
  const png = new PNG({ width: 1, height: 1 });
  png.data[0] = 1;
  png.data[1] = 2;
  png.data[2] = 3;
  png.data[3] = 255;
  fs.writeFileSync(path.join(dir, 'spacex-home-primary-nav-actual.png'), PNG.sync.write(png));
  fs.writeFileSync(path.join(dir, 'spacex-home-primary-nav-expected.png'), PNG.sync.write(png));
  const pair = findScreenshotPair(dir, 'spacex-home-primary-nav.png');
  expect(pair.actual && path.basename(pair.actual)).toBe('spacex-home-primary-nav-actual.png');
  expect(readPng(pair.actual!).data[0]).toBe(1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a failed key-region screenshot attaches a regression triage', async ({ page }, testInfo) => {
  test.skip(
    testInfo.config.updateSnapshots === 'all' || testInfo.config.updateSnapshots === 'changed',
    'Needs a real mismatch. --update-snapshots would rewrite the planted baseline and the assertion would not fail.',
  );
  await page.setContent(
    '<!doctype html><style>body{margin:0}</style><nav id="nav" style="width:120px;height:40px;background:#111"></nav>',
  );
  const context: NavigationContext = {
    id: 'fixture',
    application: 'Fixture',
    url: 'http://fixture.local/',
    navPath: 'Inline page used to prove the failure attachment.',
    keyRegions: [
      {
        id: 'nav',
        description: 'Solid navigation block',
        locator: { by: 'css', selector: '#nav' },
      },
    ],
    dynamicRegions: [],
    ariaSnapshots: [],
    landmarks: [],
  };
  const name = 'fixture-nav.png';
  const expectedPath = testInfo.snapshotPath(name, { kind: 'screenshot' });
  try {
    const actual = PNG.sync.read(await page.locator('#nav').screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' }));
    // Recolour a block large enough to beat the 1% diff budget.
    for (let i = 0; i < 400; i++) {
      const offset = i * 4;
      actual.data[offset] = 0;
      actual.data[offset + 1] = 255;
      actual.data[offset + 2] = 0;
      actual.data[offset + 3] = 255;
    }
    fs.mkdirSync(path.dirname(expectedPath), { recursive: true });
    fs.writeFileSync(expectedPath, PNG.sync.write(actual));

    await expect(expectKeyRegionScreenshots(page, context, testInfo)).rejects.toThrow();
    const markdown = testInfo.attachments.find((attachment) => attachment.name === 'navigation-triage.md');
    const json = testInfo.attachments.find((attachment) => attachment.name === 'navigation-triage.json');
    expect(markdown?.body?.toString('utf8')).toContain('likely-regression');
    expect(markdown?.body?.toString('utf8')).toContain('fixture-nav');
    const report = JSON.parse(json?.body?.toString('utf8') ?? '{}') as TriageReport;
    expect(report.verdict).toBe('likely-regression');
    expect(report.buckets.key.pixels).toBeGreaterThan(0);
    expect(report.kind).toBe('failure');
  } finally {
    fs.rmSync(expectedPath, { force: true });
  }
});

function sampleRegions(): RegionBox[] {
  return [
    {
      id: 'primary-nav',
      kind: 'key',
      description: 'Primary navigation bar (logo, section links, Upcoming Launches control)',
      mask: false,
      box: { x: 0, y: 0, width: 20, height: 8 },
    },
    {
      id: 'launch-countdown',
      kind: 'dynamic',
      description: 'Launch countdown and date chips',
      reason: 'The text is a clock or a launch window and changes without a layout change.',
      mask: true,
      box: { x: 0, y: 0, width: 6, height: 3 },
    },
  ];
}

/** Countdown pixel (1,1), nav pixel (12,4), undeclared pixel (2,9). */
function mixedSample(): TriageReport {
  return diffAt([
    [1, 1],
    [12, 4],
    [2, 9],
  ]);
}

function diffAt(points: Array<[number, number]>): TriageReport {
  const expected = blankImage(20, 10);
  const actual = cloneImage(expected);
  for (const [x, y] of points) paint(actual, x, y, BLACK);
  return triageImage({
    kind: 'sample',
    pageId: 'spacex-home',
    pageUrl: 'https://www.spacex.com/',
    screenshot: 'spacex-home-viewport.png',
    expected,
    actual,
    regions: sampleRegions(),
  });
}

function attachSample(testInfo: import('@playwright/test').TestInfo, report: TriageReport) {
  return Promise.all([
    testInfo.attach('navigation-triage.md', {
      body: Buffer.from(formatTriageMarkdown(report)),
      contentType: 'text/markdown',
    }),
    testInfo.attach('navigation-triage.json', {
      body: Buffer.from(formatTriageJson(report)),
      contentType: 'application/json',
    }),
  ]);
}
