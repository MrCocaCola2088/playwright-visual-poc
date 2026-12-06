import fs from 'fs';
import path from 'path';
import AxeBuilder from '@axe-core/playwright';
import type { ConsoleMessage, Page, Response } from '@playwright/test';
import { headingIssues, type HeadingSample } from './headings';
import type { AuditReport, CheckResult, CheckStatus, ScreenshotShot } from './model';

const LOAD_WARN_MS = 4_000;
const LOAD_FAIL_MS = 12_000;
const LINK_CAP = 50;
const LINK_CONCURRENCY = 5;
const EVIDENCE_CAP = 15;
const SCREENSHOT_BYTE_CAP = 1_800_000;

const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop 1280×800', width: 1280, height: 800 },
  { id: 'mobile', label: 'Mobile 390×844', width: 390, height: 844 },
] as const;

const SKIP_LINK =
  /\/(sign-?up|signup|log-?in|login|register|trial|checkout|cart|subscribe|account|auth|sso|password|oauth)(\/|$|\?|#)/i;

type AssetFailure = { url: string; status: number };

export async function auditPage(page: Page, requestedUrl: string, outputDir: string): Promise<AuditReport> {
  const started = Date.now();
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const assetFailures: AssetFailure[] = [];
  const mixedContent: string[] = [];

  page.on('console', (message) => {
    const line = consoleLine(message);
    if (line) consoleErrors.push(line);
  });
  page.on('pageerror', (error) => {
    pageErrors.push(trim(error.message || String(error), 300));
  });
  page.on('response', (response) => {
    const failure = assetFailure(response, requestedUrl);
    if (failure) assetFailures.push(failure);
  });
  page.on('request', (request) => {
    if (!requestedUrl.startsWith('https:')) return;
    const target = request.url();
    if (target.startsWith('http://')) mixedContent.push(target);
  });

  let responseStatus: number | null = null;
  let navigationError = '';
  let elapsedMs = 0;
  try {
    const navStarted = Date.now();
    const response = await page.goto(requestedUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForLoadState('load', { timeout: 15_000 }).catch(() => undefined);
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
    elapsedMs = Date.now() - navStarted;
    responseStatus = response ? response.status() : null;
  } catch (error) {
    elapsedMs = Date.now() - started;
    navigationError = error instanceof Error ? error.message : String(error);
  }

  await page.waitForSelector('h1, main, [role="main"]', { timeout: 8_000 }).catch(() => undefined);
  await page.evaluate(async () => {
    if (document.fonts) await document.fonts.ready;
  }).catch(() => undefined);

  const finalUrl = page.url();
  const checks: CheckResult[] = [];
  checks.push(loadCheck(requestedUrl, finalUrl, responseStatus, elapsedMs, navigationError));
  checks.push(httpsCheck(requestedUrl, finalUrl, mixedContent));
  checks.push(consoleCheck(consoleErrors, pageErrors));
  checks.push(networkCheck(assetFailures));
  checks.push(await metadataCheck(page));
  checks.push(await headingCheck(page));
  checks.push(await imageCheck(page));
  checks.push(await accessibilityCheck(page));
  checks.push(await linkCheck(page, finalUrl.startsWith('http') ? finalUrl : requestedUrl));

  fs.mkdirSync(outputDir, { recursive: true });
  const shots: ScreenshotShot[] = [];
  const overflowNotes: string[] = [];
  let overflowFail = false;
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.waitForTimeout(400);
    const box = await measureOverflow(page);
    const overflow = box.scrollWidth - box.clientWidth;
    if (overflow > 8) overflowFail = true;
    overflowNotes.push(
      `${viewport.label}: content ${box.scrollWidth}px, window ${box.clientWidth}px${overflow > 8 ? ` (${overflow}px of horizontal overflow)` : ''}.`,
    );
    const shot = await captureShot(page, outputDir, viewport);
    shots.push(shot);
  }
  checks.push(responsiveCheck(overflowFail, overflowNotes));
  checks.push(screenshotCheck(shots));

  return {
    requestedUrl,
    finalUrl: finalUrl && finalUrl !== 'about:blank' ? finalUrl : requestedUrl,
    displayHost: displayHost(requestedUrl),
    dateLabel: formatDate(new Date()),
    checkedAtIso: new Date().toISOString(),
    elapsedMs: Date.now() - started,
    checks,
    screenshots: shots,
  };
}

function loadCheck(
  requestedUrl: string,
  finalUrl: string,
  status: number | null,
  elapsedMs: number,
  navigationError: string,
): CheckResult {
  const evidence = [
    `Requested ${requestedUrl}`,
    finalUrl && finalUrl !== 'about:blank' ? `Landed on ${finalUrl}` : '',
    status === null ? 'No HTTP status was returned.' : `HTTP ${status}`,
    `Navigation took ${(elapsedMs / 1000).toFixed(1)}s.`,
    navigationError ? trim(navigationError, 500) : '',
  ].filter(Boolean);

  if (navigationError || status === null) {
    return result('load', 'Page load', 'fail', 'The page did not finish loading.', evidence);
  }
  const okStatus = status >= 200 && status < 400;
  if (!okStatus) {
    return result('load', 'Page load', 'fail', `The server responded HTTP ${status}.`, evidence);
  }
  if (elapsedMs > LOAD_FAIL_MS) {
    return result(
      'load',
      'Page load',
      'fail',
      `The page returned HTTP ${status}, but navigation took ${(elapsedMs / 1000).toFixed(1)}s, past the ${LOAD_FAIL_MS / 1000}s limit.`,
      evidence,
    );
  }
  if (elapsedMs > LOAD_WARN_MS) {
    return result(
      'load',
      'Page load',
      'warn',
      `The page returned HTTP ${status} in ${(elapsedMs / 1000).toFixed(1)}s. Under ${LOAD_WARN_MS / 1000}s is a comfortable load.`,
      evidence,
    );
  }
  const redirect = finalUrl && finalUrl !== requestedUrl && !sameDocument(requestedUrl, finalUrl) ? ` It redirected to ${finalUrl}.` : '';
  return result('load', 'Page load', 'pass', `The page returned HTTP ${status} in ${(elapsedMs / 1000).toFixed(1)}s.${redirect}`, evidence);
}

function httpsCheck(requestedUrl: string, finalUrl: string, mixed: string[]): CheckResult {
  const pageIsHttps = (finalUrl || requestedUrl).startsWith('https:');
  const unique = uniqueLines(mixed).slice(0, EVIDENCE_CAP);
  if (!requestedUrl.startsWith('https:') || !pageIsHttps) {
    return result(
      'https',
      'HTTPS and mixed content',
      'fail',
      'The page was not loaded over HTTPS.',
      [`Requested ${requestedUrl}`, finalUrl ? `Landed on ${finalUrl}` : ''].filter(Boolean),
    );
  }
  if (unique.length) {
    return result(
      'https',
      'HTTPS and mixed content',
      'fail',
      `${mixed.length} request${mixed.length === 1 ? '' : 's'} used HTTP on an HTTPS page.`,
      unique,
    );
  }
  return result('https', 'HTTPS and mixed content', 'pass', 'The page and its requests stayed on HTTPS.', []);
}

function consoleCheck(consoleErrors: string[], pageErrors: string[]): CheckResult {
  const pages = uniqueLines(pageErrors);
  const logs = uniqueLines(consoleErrors).filter((line) => !isBenignConsole(line));
  const evidence = [...pages.map((line) => `pageerror: ${line}`), ...logs.map((line) => `console: ${line}`)].slice(0, EVIDENCE_CAP);
  if (pages.length || logs.length) {
    const count = pages.length + logs.length;
    return result(
      'console',
      'Console and page errors',
      'fail',
      `${count} uncaught error${count === 1 ? '' : 's'} ${count === 1 ? 'was' : 'were'} recorded.`,
      evidence,
    );
  }
  return result('console', 'Console and page errors', 'pass', 'No uncaught page errors or console errors were recorded.', []);
}

function networkCheck(failures: AssetFailure[]): CheckResult {
  const favicon = failures.filter((item) => /favicon/i.test(item.url));
  const hard = failures.filter((item) => !/favicon/i.test(item.url));
  const lines = (items: AssetFailure[]) => items.slice(0, EVIDENCE_CAP).map((item) => `HTTP ${item.status} ${item.url}`);
  if (hard.length) {
    return result(
      'network',
      'Same-origin requests',
      'fail',
      `${hard.length} same-origin asset${hard.length === 1 ? '' : 's'} returned 4xx or 5xx.`,
      lines(hard),
    );
  }
  if (favicon.length) {
    return result(
      'network',
      'Same-origin requests',
      'warn',
      'A favicon request failed. Other same-origin assets succeeded.',
      lines(favicon),
    );
  }
  return result('network', 'Same-origin requests', 'pass', 'Same-origin images, scripts, stylesheets, and fonts returned success statuses.', []);
}

async function metadataCheck(page: Page): Promise<CheckResult> {
  const meta = await page.evaluate(() => {
    const description = document.querySelector('meta[name="description" i]')?.getAttribute('content')?.trim() ?? '';
    return { title: document.title.trim(), description };
  }).catch(() => ({ title: '', description: '' }));
  const evidence = [`Title: ${meta.title || '(empty)'}`, `Description: ${meta.description || '(empty)'}`];
  if (!meta.title && !meta.description) {
    return result('metadata', 'Title and description', 'fail', 'The page has no title and no meta description.', evidence);
  }
  if (!meta.title) return result('metadata', 'Title and description', 'fail', 'The page has no title.', evidence);
  if (!meta.description) {
    return result('metadata', 'Title and description', 'fail', 'The page has a title but no meta description.', evidence);
  }
  if (meta.description.length < 20) {
    return result('metadata', 'Title and description', 'warn', 'The meta description is very short.', evidence);
  }
  return result('metadata', 'Title and description', 'pass', 'The page has a title and a meta description.', evidence);
}

async function headingCheck(page: Page): Promise<CheckResult> {
  const headings = await page.evaluate(() =>
    [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((node) => ({
      level: Number(node.tagName.slice(1)),
      text: (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    })),
  ).catch(() => [] as HeadingSample[]);
  const issues = headingIssues(headings);
  const evidence = headings.slice(0, EVIDENCE_CAP).map((heading) => `h${heading.level} ${heading.text || '(empty)'}`);
  if (issues.length) {
    return result('headings', 'Headings', 'fail', issues.join(' '), evidence);
  }
  return result('headings', 'Headings', 'pass', `One h1, and ${headings.length} headings in order.`, evidence);
}

async function imageCheck(page: Page): Promise<CheckResult> {
  const images = await page.evaluate(() =>
    [...document.querySelectorAll('img')].map((img) => ({
      missing: !img.hasAttribute('alt'),
      src: (img.currentSrc || img.getAttribute('src') || '').slice(0, 160),
    })),
  ).catch(() => [] as { missing: boolean; src: string }[]);
  const missing = images.filter((image) => image.missing);
  if (!images.length) {
    return result('images', 'Image alternative text', 'pass', 'The page has no img elements.', []);
  }
  if (missing.length) {
    return result(
      'images',
      'Image alternative text',
      'fail',
      `${missing.length} of ${images.length} images have no alt attribute.`,
      missing.slice(0, EVIDENCE_CAP).map((image) => image.src || '(image with no src)'),
    );
  }
  return result('images', 'Image alternative text', 'pass', `All ${images.length} images have an alt attribute.`, []);
}

async function accessibilityCheck(page: Page): Promise<CheckResult> {
  try {
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const violations = scan.violations;
    const serious = violations.filter((item) => item.impact === 'critical' || item.impact === 'serious');
    const moderate = violations.filter((item) => item.impact === 'moderate' || item.impact === 'minor');
    const evidence = violations.slice(0, EVIDENCE_CAP).map((item) => {
      const target = item.nodes[0]?.target?.join(' ') || '';
      return `${item.impact ?? 'unknown'} ${item.id}: ${item.help}${target ? ` (${target})` : ''} — ${item.nodes.length} instance${item.nodes.length === 1 ? '' : 's'}`;
    });
    if (serious.length) {
      return result(
        'accessibility',
        'Accessibility',
        'fail',
        `${serious.length} critical or serious WCAG finding${serious.length === 1 ? '' : 's'}, and ${moderate.length} moderate or minor.`,
        evidence,
      );
    }
    if (moderate.length) {
      return result(
        'accessibility',
        'Accessibility',
        'warn',
        `${moderate.length} moderate or minor WCAG finding${moderate.length === 1 ? '' : 's'}. None are critical or serious.`,
        evidence,
      );
    }
    return result('accessibility', 'Accessibility', 'pass', 'No WCAG A or AA violations were detected on the rendered page.', []);
  } catch (error) {
    return result(
      'accessibility',
      'Accessibility',
      'fail',
      'The accessibility scan could not finish.',
      [error instanceof Error ? trim(error.message, 400) : String(error)],
    );
  }
}

async function linkCheck(page: Page, baseUrl: string): Promise<CheckResult> {
  let origin: string;
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    return result('links', 'Same-origin links', 'fail', 'The page URL could not be parsed, so links were not checked.', [baseUrl]);
  }
  const hrefs = await page.evaluate(() =>
    [...document.querySelectorAll('a[href]')].map((anchor) => anchor.getAttribute('href') || ''),
  ).catch(() => [] as string[]);

  const skipped: string[] = [];
  const targets: string[] = [];
  const seen = new Set<string>();
  for (const href of hrefs) {
    const resolved = resolveHref(href, baseUrl);
    if (!resolved) continue;
    if (resolved.origin !== origin) continue;
    if (seen.has(resolved.href)) continue;
    seen.add(resolved.href);
    if (SKIP_LINK.test(resolved.pathname + resolved.search)) {
      skipped.push(resolved.href);
      continue;
    }
    targets.push(resolved.href);
  }
  const capped = targets.slice(0, LINK_CAP);
  const leftover = targets.length - capped.length;
  const broken: string[] = [];
  await mapPool(capped, LINK_CONCURRENCY, async (target) => {
    try {
      const response = await page.request.get(target, { timeout: 12_000, failOnStatusCode: false, maxRedirects: 5 });
      if (response.status() >= 400) broken.push(`HTTP ${response.status()} ${target}`);
    } catch (error) {
      const message = error instanceof Error ? error.message.split('\n')[0] : String(error);
      broken.push(`Request failed ${target} (${trim(message, 160)})`);
    }
  });
  const evidence = [
    ...broken.slice(0, EVIDENCE_CAP),
    leftover > 0 ? `${leftover} further same-origin links were not requested (cap is ${LINK_CAP}).` : '',
    skipped.length ? `${skipped.length} sign-up, login, checkout, or password links were left unrequested.` : '',
  ].filter(Boolean);
  if (broken.length) {
    return result(
      'links',
      'Same-origin links',
      'fail',
      `${broken.length} of ${capped.length} checked links returned an error.`,
      evidence,
    );
  }
  return result(
    'links',
    'Same-origin links',
    'pass',
    capped.length
      ? `${capped.length} same-origin links responded without a 4xx or 5xx.`
      : 'The page has no same-origin links to check.',
    evidence,
  );
}

function responsiveCheck(overflowFail: boolean, notes: string[]): CheckResult {
  if (overflowFail) {
    return result('responsive', 'Layout at two widths', 'fail', 'The page scrolls horizontally at one or both widths.', notes);
  }
  return result('responsive', 'Layout at two widths', 'pass', 'Desktop and mobile widths fit without horizontal overflow.', notes);
}

function screenshotCheck(shots: ScreenshotShot[]): CheckResult {
  const missing = shots.filter((shot) => !shot.file || !fs.existsSync(shot.file));
  if (missing.length) {
    return result('screenshots', 'Screenshots', 'fail', 'A screenshot could not be saved.', missing.map((shot) => shot.label));
  }
  return result('screenshots', 'Screenshots', 'pass', 'A full-page screenshot was saved for desktop and mobile.', shots.map((shot) => shot.label));
}

async function captureShot(
  page: Page,
  outputDir: string,
  viewport: (typeof VIEWPORTS)[number],
): Promise<ScreenshotShot> {
  const file = path.join(outputDir, `screenshot-${viewport.id}.jpg`);
  await page.screenshot({
    path: file,
    type: 'jpeg',
    quality: 55,
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
  });
  let note = '';
  if (fs.existsSync(file) && fs.statSync(file).size > SCREENSHOT_BYTE_CAP) {
    const size = page.viewportSize() ?? { width: viewport.width, height: viewport.height };
    await page.screenshot({
      path: file,
      type: 'jpeg',
      quality: 50,
      animations: 'disabled',
      caret: 'hide',
      clip: { x: 0, y: 0, width: size.width, height: Math.min(3600, 3600) },
    });
    note = 'Top 3600px. The full-page image was too large to embed.';
  }
  return {
    label: viewport.label,
    file,
    width: viewport.width,
    height: viewport.height,
    note: note || 'Shown from the top of the full-page capture.',
  };
}

async function measureOverflow(page: Page): Promise<{ scrollWidth: number; clientWidth: number }> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const body = document.body;
    return {
      scrollWidth: Math.max(root.scrollWidth, body ? body.scrollWidth : 0),
      clientWidth: root.clientWidth,
    };
  });
}

function assetFailure(response: Response, requestedUrl: string): AssetFailure | null {
  const status = response.status();
  if (status < 400) return null;
  const type = response.request().resourceType();
  if (!['image', 'stylesheet', 'script', 'font', 'media'].includes(type)) return null;
  let pageOrigin = '';
  let assetOrigin = '';
  try {
    pageOrigin = new URL(requestedUrl).origin;
    assetOrigin = new URL(response.url()).origin;
  } catch {
    return null;
  }
  if (pageOrigin !== assetOrigin) return null;
  return { url: response.url(), status };
}

function consoleLine(message: ConsoleMessage): string | null {
  if (message.type() !== 'error') return null;
  const text = message.text();
  if (!text) return null;
  return trim(text, 300);
}

function isBenignConsole(line: string): boolean {
  return /ResizeObserver loop/i.test(line) || /Failed to load resource/i.test(line);
}

function resolveHref(href: string, base: string): URL | null {
  const raw = href.trim();
  if (!raw || raw.startsWith('#') || /^mailto:|^tel:|^javascript:/i.test(raw)) return null;
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}

function sameDocument(a: string, b: string): boolean {
  try {
    const left = new URL(a);
    const right = new URL(b);
    return left.origin === right.origin && left.pathname === right.pathname && left.search === right.search;
  } catch {
    return a === b;
  }
}

function displayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function formatDate(date: Date): string {
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(date);
  return `${day}, ${time} UTC`;
}

function result(id: string, title: string, status: CheckStatus, summary: string, evidence: string[]): CheckResult {
  return { id, title, status, summary, evidence: evidence.filter(Boolean) };
}

function uniqueLines(lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const value = line.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function trim(value: string, max: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
}

async function mapPool<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await task(items[index]);
    }
  });
  await Promise.all(workers);
}
