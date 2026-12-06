/**
 * @site Navigation Context
 * -----------------------------------------------
 * Source of truth: navigation/contexts/eurosign.ts
 * Application: Eurosign English homepage
 * Entry URL:   https://www.eurosign.com/en/
 * Key regions: #menu header, hero h1, first "Check our offers" link, #footer
 * Dynamic:     cookie notice, logo marquee, language menu, accessibility control
 * Gate:        LIVE_SITE=1 (project live-chromium). Not part of the TodoMVC run.
 * Read-only:   no demo booking, no sign-in, no form submit.
 * -----------------------------------------------
 */
import fs from 'fs';
import path from 'path';
import { expect, test, type Page } from '@playwright/test';
import { eurosignHome } from '../../navigation/contexts/eurosign';
import { collectRegionBoxes, expectAriaSnapshots, expectKeyRegionScreenshots, openNavigationPage, MASK_COLOR } from '../../navigation/run';
import { resolveLocator } from '../../navigation/locators';
import { formatTriageJson, triageImage } from '../../navigation/triage';
import { decodePng, writeTrio } from '../../navigation/thumbs';
import type { RegionBox, TriageReport } from '../../navigation/types';
import { auditPage } from '../../sanity/audit';
import { writeSanityPdf } from '../../sanity/pdf';
import { renderVisualTriage, type VisualTriage } from '../../sanity/triage-section';

const stylePath = path.resolve(eurosignHome.stabilizeCssPath || '');

test.describe('Eurosign home navigation context', () => {
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  test.beforeEach(async ({ page }) => {
    await openNavigationPage(page, eurosignHome);
  });

  test('ARIA snapshots follow the context', async ({ page }) => {
    await expectAriaSnapshots(page, eurosignHome);
  });

  test('key regions and the viewport are screenshotted on desktop and mobile', async ({ page }, testInfo) => {
    await captureViewport(page, 'desktop');
    await expectKeyRegionScreenshots(page, eurosignHome, testInfo, { suffix: '-desktop' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await captureViewport(page, 'mobile');
    await expectKeyRegionScreenshots(page, eurosignHome, testInfo, { suffix: '-mobile' });
  });

  test('triage separates a live marquee from a simulated call-to-action change', async ({ page }, testInfo) => {
    const first = await grab(page, true);
    await openNavigationPage(page, eurosignHome);
    const second = await grab(page, true);
    const live = classify(first.bytes, second.bytes, first.boxes, 'eurosign-live-second-visit.png', 'sample');

    const baseline = second;
    await page.locator('a.discover').first().evaluate((element) => {
      const link = element as HTMLElement;
      link.style.backgroundColor = '#b42318';
      link.style.color = '#ffffff';
    });
    const regressed = await grab(page);
    const regression = classify(baseline.bytes, regressed.bytes, baseline.boxes, 'eurosign-simulated-cta.png', 'sample');

    await openNavigationPage(page, eurosignHome);
    await page.locator('.listIconClient').first().scrollIntoViewIfNeeded();
    const noiseBaseline = await grab(page);
    await page.evaluate(() => {
      document.querySelectorAll('.js-marquee').forEach((node) => {
        (node as HTMLElement).style.transform = 'translateX(-120px)';
      });
    });
    const noisy = await grab(page);
    const noise = classify(noiseBaseline.bytes, noisy.bytes, noiseBaseline.boxes, 'eurosign-simulated-marquee.png', 'sample');

    const outDir = path.resolve('docs/reports/eurosign-triage');
    fs.mkdirSync(outDir, { recursive: true });
    const ctaBox = boxOf(baseline.boxes, 'offers-cta');
    const marqueeBox = boxOf(noiseBaseline.boxes, 'logo-marquee');
    writeTrio(decodePng(baseline.bytes), decodePng(regressed.bytes), ctaBox, {
      before: path.join(outDir, 'cta-before.png'),
      after: path.join(outDir, 'cta-after.png'),
      diff: path.join(outDir, 'cta-diff.png'),
    });
    writeTrio(decodePng(noiseBaseline.bytes), decodePng(noisy.bytes), marqueeBox, {
      before: path.join(outDir, 'marquee-before.png'),
      after: path.join(outDir, 'marquee-after.png'),
      diff: path.join(outDir, 'marquee-diff.png'),
    });

    const markdown = [
      '# Eurosign visual triage',
      '',
      '## Live second visit',
      '',
      `Verdict: \`${live.verdict}\`. ${live.summary}`,
      '',
      'This is a real second load, not an injected change.',
      '',
      '## Simulated: hero call to action recolored',
      '',
      'Not a real release. The first "Check our offers" button was recolored in the browser.',
      '',
      `Verdict: \`${regression.verdict}\`. ${regression.summary}`,
      '',
      '## Simulated: logo marquee shifted',
      '',
      'Not a real release. The customer-logo strip was slid sideways in the browser.',
      '',
      `Verdict: \`${noise.verdict}\`. ${noise.summary}`,
      '',
    ].join('\n');
    const json = JSON.stringify(
      { live, simulatedRegression: regression, simulatedNoise: noise },
      null,
      2,
    );
    fs.writeFileSync(path.join(outDir, 'summary.md'), markdown);
    fs.writeFileSync(path.join(outDir, 'summary.json'), json);
    await testInfo.attach('eurosign-triage.md', { body: Buffer.from(markdown), contentType: 'text/markdown' });
    await testInfo.attach('eurosign-triage.json', { body: Buffer.from(json), contentType: 'application/json' });

    expect(regression.verdict, regression.summary).toBe('likely-regression');
    expect(regression.buckets.key.pixels).toBeGreaterThan(0);
    expect(noise.verdict, noise.summary).toBe('likely-noise');
    expect(noise.buckets.key.pixels, noise.summary).toBe(0);
    expect(noise.buckets.dynamic.pixels).toBeGreaterThan(0);

    if (process.env.EUROSIGH_WRITE_REPORT === '1') {
      const audit = await auditPage(page, eurosignHome.url, path.resolve('sanity-report'));
      const section: VisualTriage = {
        regions: [
          ...eurosignHome.keyRegions.map((region) => ({
            id: region.id,
            kind: 'key' as const,
            description: region.description,
          })),
          ...eurosignHome.dynamicRegions.map((region) => ({
            id: region.id,
            kind: 'dynamic' as const,
            description: region.description,
            reason: region.reason,
          })),
        ],
        liveSummary: describeLive(live),
        shots: [
          {
            title: 'Hero call to action recolored',
            label: 'Simulated regression',
            verdict: regression.verdict,
            summary: regression.summary,
            before: path.join(outDir, 'cta-before.png'),
            after: path.join(outDir, 'cta-after.png'),
            diff: path.join(outDir, 'cta-diff.png'),
          },
          {
            title: 'Customer-logo marquee shifted',
            label: 'Simulated noise',
            verdict: noise.verdict,
            summary: noise.summary,
            before: path.join(outDir, 'marquee-before.png'),
            after: path.join(outDir, 'marquee-after.png'),
            diff: path.join(outDir, 'marquee-diff.png'),
          },
        ],
        takeaway:
          'Recoloring Check our offers lands in a key region, so triage calls it a likely regression. Sliding the logo marquee lands in a region declared as moving, so triage calls it likely noise, the way a timestamp would be noise. A pixel diff alone cannot tell those apart.',
      };
      await writeSanityPdf(
        page,
        audit,
        path.resolve('docs/reports/sanity-report-eurosign.pdf'),
        path.resolve('sanity-report'),
        renderVisualTriage(section),
      );
      fs.copyFileSync(path.join(outDir, 'summary.md'), path.resolve('docs/reports/eurosign-triage.md'));
      fs.copyFileSync(path.join(outDir, 'summary.json'), path.resolve('docs/reports/eurosign-triage.json'));
    }
  });
});

async function captureViewport(page: Page, suffix: string) {
  const masks = eurosignHome.dynamicRegions
    .filter((region) => region.mask !== false)
    .map((region) => resolveLocator(page, region.locator));
  await expect(page).toHaveScreenshot(`eurosign-viewport-${suffix}.png`, {
    mask: masks,
    maskColor: MASK_COLOR,
    stylePath,
    animations: 'disabled',
    caret: 'hide',
  });
}

async function grab(page: Page, scrollTop = false): Promise<{ bytes: Buffer; boxes: RegionBox[] }> {
  if (scrollTop) await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              }),
      ),
    );
  });
  const boxes = await collectRegionBoxes(page, eurosignHome);
  const bytes = await page.screenshot({ type: 'png', animations: 'disabled', caret: 'hide', scale: 'css' });
  return { bytes, boxes };
}

function classify(
  expected: Buffer,
  actual: Buffer,
  boxes: RegionBox[],
  screenshot: string,
  kind: 'sample' | 'failure',
): TriageReport {
  return triageImage({
    kind,
    pageId: eurosignHome.id,
    pageUrl: eurosignHome.url,
    screenshot,
    expected: decodePng(expected),
    actual: decodePng(actual),
    regions: boxes,
  });
}

function boxOf(boxes: RegionBox[], id: string) {
  const found = boxes.find((box) => box.id === id || box.id.startsWith(`${id}[`));
  if (!found) throw new Error(`No box for ${id}`);
  return found.box;
}

function describeLive(report: TriageReport): string {
  if (report.changedPixels === 0) {
    return 'A second visit produced no pixel change above the tolerance. The header, headline, call to action, and footer matched.';
  }
  const parts = [`A second visit changed ${report.changedPixels} pixels. Overall label: ${report.verdict}.`];
  const dynamic = report.buckets.dynamic.pixels;
  const key = report.buckets.key.pixels;
  const undeclared = report.buckets.undeclared.pixels;
  if (dynamic) {
    parts.push(
      `${dynamic} of them sit in a declared dynamic region (the hero demo, the logo marquee, the cookie notice, the language menu, or the accessibility control). Those are noise, the same way a timestamp would be noise.`,
    );
  }
  if (key > 0 && key < 80) {
    parts.push(
      `${key} sit in a key region. That is a speck, not a moved link or a rewritten label. Triage still flags any key-region hit, including a handful of pixels.`,
    );
  } else if (key) {
    parts.push(`${key} sit in a key region, which triage reads as a likely regression.`);
  }
  if (undeclared) {
    parts.push(`${undeclared} sit outside every declared region and need a look.`);
  }
  return parts.join(' ');
}
