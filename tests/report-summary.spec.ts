import { test, expect } from '@playwright/test';
import { wantsSanitySuite, validateSanityUrl } from '../sanity/cli';
import { headingIssues } from '../sanity/headings';
import { escapeHtml } from '../sanity/html';
import type { AuditReport, CheckResult } from '../sanity/model';
import { overallFindings, recommendations, scoreChecks } from '../sanity/summary';

test.beforeEach(({ }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Pure checks run once');
});

test('sanity command detection ignores the normal suite', () => {
  expect(wantsSanitySuite(['node', 'playwright', 'test'])).toBe(false);
  expect(wantsSanitySuite(['playwright', 'test', 'tests/report-summary.spec.ts'])).toBe(false);
  expect(wantsSanitySuite(['playwright', 'test', 'sanity'])).toBe(true);
  expect(wantsSanitySuite(['playwright', 'test', 'tests/sanity/sanity.spec.ts'])).toBe(true);
});

test('sanity URL must be http or https', () => {
  expect(validateSanityUrl('https://example.com/path').hostname).toBe('example.com');
  expect(() => validateSanityUrl('not a url')).toThrow(/not a valid URL/);
  expect(() => validateSanityUrl('ftp://example.com')).toThrow(/http or https/);
});

test('heading outline requires one h1 and no skipped levels', () => {
  expect(headingIssues([{ level: 1, text: 'Welcome' }, { level: 2, text: 'Next' }])).toEqual([]);
  expect(headingIssues([])).toEqual(['The page has no h1. A single h1 should state what the page is.']);
  expect(headingIssues([{ level: 1, text: 'A' }, { level: 1, text: 'B' }])[0]).toMatch(/2 h1/);
  expect(headingIssues([{ level: 1, text: 'A' }, { level: 3, text: 'Skip' }])[0]).toMatch(/jumps from h1 to h3/);
});

test('score treats a warning as half a pass', () => {
  const checks = [
    check('a', 'pass'),
    check('b', 'pass'),
    check('c', 'warn'),
    check('d', 'fail'),
  ];
  expect(scoreChecks(checks)).toBe(63);
});

test('overall findings name the failures and stay free of markup', () => {
  const report = sampleReport([
    check('load', 'pass', 'Page load', 'Loaded.'),
    check('images', 'fail', 'Image alternative text', '2 images have no alt.'),
  ]);
  const text = overallFindings(report);
  expect(text).toContain('read-only');
  expect(text).toContain('image alternative text');
  expect(text).not.toContain('<');
});

test('recommendations put failures ahead of warnings', () => {
  const items = recommendations([
    check('metadata', 'warn', 'Title and description', 'Short description.'),
    check('links', 'fail', 'Same-origin links', 'One link returned 404.'),
  ]);
  expect(items.map((item) => item.priority)).toEqual(['High', 'Medium']);
  expect(items[0].title).toBe('Same-origin links');
});

test('html escape covers evidence that could break the report', () => {
  expect(escapeHtml(`<img src="x" onerror="alert(1)"> & co`)).toBe(
    '&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt; &amp; co',
  );
});

function check(id: string, status: CheckResult['status'], title = id, summary = title): CheckResult {
  return { id, title, status, summary, evidence: [] };
}

function sampleReport(checks: CheckResult[]): AuditReport {
  return {
    requestedUrl: 'https://example.com/',
    finalUrl: 'https://example.com/',
    displayHost: 'example.com',
    dateLabel: '6 December 2026, 12:00 UTC',
    checkedAtIso: '2026-12-06T12:00:00.000Z',
    elapsedMs: 1000,
    checks,
    screenshots: [],
  };
}
