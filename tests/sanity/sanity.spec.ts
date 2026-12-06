/**
 * Generic sanity check. The URL is the only input.
 *
 *   SANITY_URL=https://example.com npx playwright test sanity
 *   npm run sanity -- --url=https://example.com
 *
 * Read-only: the test does not click, submit forms, or create accounts.
 * Findings are collected before any assertion, then written to a PDF.
 */
import path from 'path';
import { expect, test } from '@playwright/test';
import { auditPage } from '../../sanity/audit';
import { writeSanityPdf } from '../../sanity/pdf';

test('sanity check', async ({ page }, testInfo) => {
  const url = process.env.SANITY_URL?.trim();
  if (!url) {
    throw new Error(
      'Missing target URL. Example: SANITY_URL=https://example.com npx playwright test sanity',
    );
  }
  test.setTimeout(180_000);
  const outputDir = path.resolve(process.env.SANITY_OUTPUT_DIR || path.join(process.cwd(), 'sanity-report'));
  const report = await auditPage(page, url, outputDir);
  const pdfPath = path.resolve(process.env.SANITY_REPORT_PATH || path.join(outputDir, 'sanity-report.pdf'));
  await writeSanityPdf(page, report, pdfPath, outputDir);
  await testInfo.attach('sanity-report.pdf', { path: pdfPath, contentType: 'application/pdf' });

  const failures = report.checks.filter((check) => check.status === 'fail');
  expect(
    failures.map((check) => check.title),
    failures.map((check) => `${check.title}: ${check.summary}`).join('\n'),
  ).toEqual([]);
});
