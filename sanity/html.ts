import fs from 'fs';
import type { AuditReport, CheckResult, Recommendation } from './model';
import { countStatus, overallFindings, recommendations, scoreChecks, scoreLabel } from './summary';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderReportHtml(report: AuditReport, extraHtml = ''): string {
  const score = scoreChecks(report.checks);
  const label = scoreLabel(score);
  const passes = countStatus(report.checks, 'pass');
  const warns = countStatus(report.checks, 'warn');
  const fails = countStatus(report.checks, 'fail');
  const bugs = report.checks.filter((check) => check.status === 'fail');
  const advice = recommendations(report.checks);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Sanity check — ${escapeHtml(report.displayHost)}</title>
  <style>
    @page { size: A4; margin: 16mm 14mm 18mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0 14mm; color: #1c2430; font-family: "Segoe UI", Helvetica, Arial, sans-serif; font-size: 11pt; line-height: 1.45; }
    h1, h2, h3 { font-family: Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif; font-weight: 500; color: #14202e; }
    h1 { font-size: 26pt; line-height: 1.05; margin: 2px 0 4px; }
    h2 { font-size: 15pt; margin: 12px 0 6px; padding-top: 6px; border-top: 1px solid #d5dbe3; }
    h3 { font-size: 12.5pt; margin: 0 0 4px; }
    a { color: #1a4f86; }
    .kicker { letter-spacing: 0.16em; text-transform: uppercase; font-size: 8.5pt; color: #5c6b7a; margin: 0; }
    .url { margin: 0 0 4px; word-break: break-all; }
    .when { margin: 0; color: #3d4a59; }
    .score-row { display: flex; gap: 16px; align-items: flex-end; margin: 10px 0 4px; }
    .score-num { font-family: Georgia, serif; font-size: 34pt; line-height: 0.9; }
    .score-side { padding-bottom: 4px; }
    .score-label { margin: 0; font-size: 13pt; }
    .counts { margin: 2px 0 0; color: #3d4a59; }
    .lede { margin: 6px 0 8px; }
    .note { font-size: 9pt; color: #5c6b7a; margin: 4px 0 0; }
    table { width: 100%; border-collapse: collapse; margin: 6px 0 0; font-size: 10pt; }
    th, td { text-align: left; vertical-align: top; padding: 3px 8px 3px 0; border-bottom: 1px solid #e4e8ee; }
    th { font-size: 8.5pt; letter-spacing: 0.04em; text-transform: uppercase; color: #5c6b7a; font-weight: 600; }
    td.summary { color: #243140; }
    .pill { display: inline-block; min-width: 52px; text-align: center; padding: 1px 8px; border-radius: 999px; font-size: 8.5pt; font-weight: 600; }
    .pass { background: #e5f4ea; color: #146c36; }
    .warn { background: #fff4d6; color: #8a5a00; }
    .fail { background: #fde8e8; color: #9b1c1c; }
    .high { background: #fde8e8; color: #9b1c1c; }
    .medium { background: #fff4d6; color: #8a5a00; }
    .card { break-inside: avoid; margin: 0 0 14px; }
    .evidence { font-family: ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, monospace; font-size: 8.5pt; background: #f4f6f8; padding: 8px 10px; white-space: pre-wrap; word-break: break-word; margin: 6px 0 0; }
    figure { margin: 0 0 16px; }
    figcaption { font-size: 9pt; color: #3d4a59; margin-bottom: 6px; }
    img.shot { width: 100%; height: auto; max-height: 230mm; object-fit: cover; object-position: top; border: 1px solid #d5dbe3; }
    .page-break { break-before: page; }
  </style>
</head>
<body>
  <p class="kicker">Sanity check</p>
  <h1>${escapeHtml(report.displayHost)}</h1>
  <p class="url">${escapeHtml(report.finalUrl)}</p>
  <p class="when">${escapeHtml(report.dateLabel)} · ${escapeHtml(formatElapsed(report.elapsedMs))} in the browser</p>
  <div class="score-row">
    <div class="score-num">${score}</div>
    <div class="score-side">
      <p class="score-label">${escapeHtml(label)}</p>
      <p class="counts">${passes} passed · ${warns} warning${warns === 1 ? '' : 's'} · ${fails} failure${fails === 1 ? '' : 's'}</p>
    </div>
  </div>
  <h2>Overall findings</h2>
  <p class="lede">${escapeHtml(overallFindings(report))}</p>
  <p class="note">Score: a pass is 1, a warning is 0.5, a failure is 0, out of 100. Automated and read-only. Not a full accessibility audit or a security review.</p>

  <h2>Results</h2>
  <table>
    <thead><tr><th>Check</th><th>Status</th><th>Summary</th></tr></thead>
    <tbody>
      ${report.checks.map(row).join('')}
    </tbody>
  </table>

  <h2 class="page-break">Possible bugs</h2>
  ${bugs.length ? bugs.map(bugCard).join('') : '<p>No check failed. Warnings, if any, are under Recommendations.</p>'}

  <h2>Recommendations</h2>
  ${advice.length ? advice.map(adviceCard).join('') : '<p>No change is recommended from this pass.</p>'}

  <h2 class="page-break">Screenshots</h2>
  ${report.screenshots.map(shot).join('') || '<p>No screenshot was captured.</p>'}
  <p class="note">Each figure is the full-page capture, shown from the top so it stays readable. Animations were disabled.</p>
  ${extraHtml}
</body>
</html>`;
}

function formatElapsed(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function row(check: CheckResult): string {
  return `<tr>
    <td>${escapeHtml(check.title)}</td>
    <td><span class="pill ${check.status}">${escapeHtml(check.status)}</span></td>
    <td class="summary">${escapeHtml(check.summary)}</td>
  </tr>`;
}

function bugCard(check: CheckResult): string {
  const lines = cap(check.evidence, 12);
  return `<section class="card">
    <h3>${escapeHtml(check.title)}</h3>
    <p>${escapeHtml(check.summary)}</p>
    ${lines.length ? `<div class="evidence">${lines.map(escapeHtml).join('\n')}</div>` : ''}
  </section>`;
}

function adviceCard(item: Recommendation): string {
  const cls = item.priority === 'High' ? 'high' : 'medium';
  return `<section class="card">
    <h3><span class="pill ${cls}">${item.priority}</span> ${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.text)}</p>
  </section>`;
}

function shot(item: AuditReport['screenshots'][number]): string {
  let src = '';
  if (fs.existsSync(item.file)) {
    const bytes = fs.readFileSync(item.file);
    src = `data:image/jpeg;base64,${bytes.toString('base64')}`;
  }
  const caption = [item.label, item.note].filter(Boolean).join(' — ');
  return `<figure>
    <figcaption>${escapeHtml(caption)}</figcaption>
    ${src ? `<img class="shot" alt="${escapeHtml(item.label)}" src="${src}" />` : '<p>Screenshot file was not available.</p>'}
  </figure>`;
}

function cap(lines: readonly string[], max: number): string[] {
  if (lines.length <= max) return [...lines];
  return [...lines.slice(0, max), `… and ${lines.length - max} more`];
}
