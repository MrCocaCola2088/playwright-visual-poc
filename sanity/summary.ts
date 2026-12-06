import type { AuditReport, CheckResult, CheckStatus, Recommendation } from './model';

export function countStatus(checks: readonly CheckResult[], status: CheckStatus): number {
  return checks.filter((check) => check.status === status).length;
}

/** 100 when every check passes. A warning counts as half a pass. A failure counts as zero. */
export function scoreChecks(checks: readonly CheckResult[]): number {
  if (!checks.length) return 0;
  const points = checks.reduce((sum, check) => {
    if (check.status === 'pass') return sum + 1;
    if (check.status === 'warn') return sum + 0.5;
    return sum;
  }, 0);
  return Math.round((points / checks.length) * 100);
}

export function scoreLabel(score: number): string {
  if (score >= 90) return 'In good shape';
  if (score >= 70) return 'Worth a closer look';
  return 'Needs attention';
}

export function overallFindings(report: AuditReport): string {
  const fails = report.checks.filter((check) => check.status === 'fail');
  const warns = report.checks.filter((check) => check.status === 'warn');
  const passes = countStatus(report.checks, 'pass');
  const lead = `This is a read-only check of ${report.finalUrl}, run on ${report.dateLabel}. No forms were submitted and no account was created.`;
  const countBits = [
    `${passes} of ${report.checks.length} checks passed`,
    warns.length === 1 ? '1 produced a warning' : warns.length ? `${warns.length} produced warnings` : '',
    fails.length === 1 ? '1 failed' : fails.length ? `${fails.length} failed` : '',
  ].filter(Boolean);
  const counts = `${joinClauses(countBits)}.`;
  if (!fails.length && !warns.length) {
    return `${lead} ${counts} Nothing in this pass needs a change.`;
  }
  if (!fails.length) {
    return `${lead} ${counts} The warnings are listed under Recommendations. None of them stopped the page from loading.`;
  }
  const names = fails.map((check) => check.title.toLowerCase());
  return `${lead} ${counts} The items to fix first are ${joinNames(names)}. Evidence is under Possible bugs, and a suggested order of work is under Recommendations.`;
}

function joinClauses(parts: string[]): string {
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]}, and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

function joinNames(names: string[]): string {
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

const ADVICE: Record<string, (check: CheckResult) => string> = {
  load: (check) =>
    `Aim for the document to finish loading in a few seconds. ${check.summary} When the status is already successful, the usual causes are large images, render-blocking scripts, and third-party tags.`,
  https: (check) =>
    `Serve the page and every embedded asset over HTTPS. ${check.summary} Mixed content is blocked by current browsers and undermines the lock icon.`,
  console: (check) =>
    `Clear uncaught exceptions and console errors from the page’s own scripts. ${check.summary} An error that only appears in a third-party tag still breaks the experience for visitors.`,
  network: (check) =>
    `Same-origin images, scripts, and stylesheets should not return 4xx or 5xx. ${check.summary} A missing file often leaves a blank region or a feature that never starts.`,
  metadata: (check) =>
    `Set a specific <title> and a meta description. ${check.summary} These are what a browser tab, a search result, and a shared link show before anyone opens the page.`,
  headings: (check) =>
    `Keep a single h1, and do not skip a level between headings. ${check.summary} Screen-reader users move through the page by that outline.`,
  images: (check) =>
    `Give every image an alt attribute. ${check.summary} Use a short description when the image carries meaning, and an empty alt when it is decorative so assistive technology skips it.`,
  links: (check) =>
    `Same-origin links should answer with a success status for an anonymous visitor. ${check.summary} Links that look like sign-up, login, checkout, or password reset were not requested. A 403 can also mean the host blocked an automated client, so confirm the URL in a normal browser before treating it as a broken page.`,
  accessibility: (check) =>
    `Fix the accessibility findings in impact order: critical, then serious, then moderate. ${check.summary} The scan covers WCAG 2.0 and 2.1 A and AA rules that can be checked from the rendered page. It is not a full audit.`,
  responsive: (check) =>
    `The page should fit the window at a phone width and a desktop width without a horizontal scrollbar. ${check.summary} Overflow usually comes from a fixed-width element, a long unbreakable string, or a negative margin.`,
  screenshots: () =>
    `Screenshots of the desktop and mobile layouts are at the end of this report. Use them to see what a visitor sees above and below the fold.`,
};

export function recommendations(checks: readonly CheckResult[]): Recommendation[] {
  const items: Recommendation[] = [];
  for (const check of checks) {
    if (check.status === 'pass') continue;
    const advise = ADVICE[check.id];
    items.push({
      priority: check.status === 'fail' ? 'High' : 'Medium',
      title: check.title,
      text: advise ? advise(check) : check.summary,
    });
  }
  const rank = { High: 0, Medium: 1 };
  return items.sort((a, b) => rank[a.priority] - rank[b.priority]);
}
