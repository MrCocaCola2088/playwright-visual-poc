import fs from 'fs';
import { escapeHtml } from './html';

export type TriageRegionRow = {
  id: string;
  kind: 'key' | 'dynamic';
  description: string;
  reason?: string;
};

export type TriageShot = {
  title: string;
  label: string;
  verdict: string;
  summary: string;
  before: string;
  after: string;
  diff: string;
};

export type VisualTriage = {
  regions: TriageRegionRow[];
  liveSummary: string;
  shots: TriageShot[];
  takeaway: string;
};

export function renderVisualTriage(section: VisualTriage): string {
  return `<h2 class="page-break">Visual triage (Navigation Context)</h2>
<style>
  .triage-note { font-size: 10.5pt; }
  .sim { font-size: 8.5pt; letter-spacing: 0.08em; text-transform: uppercase; color: #8a5a00; margin: 0; }
  .trio { display: flex; gap: 8px; margin: 6px 0 12px; }
  .trio figure { flex: 1; margin: 0; }
  .trio img { width: 100%; height: auto; border: 1px solid #d5dbe3; }
  .trio figcaption { font-size: 8.5pt; color: #3d4a59; }
</style>
<p class="triage-note">A pixel diff only says that something moved. The Navigation Context names the regions that are allowed to move and the selectors that are the contract. Triage then puts each changed pixel in one bucket: a key region (likely a real regression), a dynamic region (likely noise, such as a timestamp or a moving logo), or neither (needs review).</p>
<h3>What the context declares</h3>
<table>
  <thead><tr><th>Region</th><th>Kind</th><th>Why it is in the contract</th></tr></thead>
  <tbody>
    ${section.regions
      .map(
        (region) => `<tr>
      <td><code>${escapeHtml(region.id)}</code><br>${escapeHtml(region.description)}</td>
      <td>${escapeHtml(region.kind)}</td>
      <td>${escapeHtml(region.reason || region.description)}</td>
    </tr>`,
      )
      .join('')}
  </tbody>
</table>
<h3>Two visits to the live page</h3>
<p>${escapeHtml(section.liveSummary)}</p>
${section.shots.map(shotCard).join('')}
<h3>Takeaway</h3>
<p>${escapeHtml(section.takeaway)}</p>`;
}

function shotCard(shot: TriageShot): string {
  return `<section class="card">
    <p class="sim">${escapeHtml(shot.label)}</p>
    <h3>${escapeHtml(shot.title)} <span class="pill ${pillClass(shot.verdict)}">${escapeHtml(shot.verdict)}</span></h3>
    <p>${escapeHtml(shot.summary)}</p>
    <div class="trio">
      ${frame('Before', shot.before)}
      ${frame('After', shot.after)}
      ${frame('Diff', shot.diff)}
    </div>
  </section>`;
}

function frame(caption: string, file: string): string {
  const src = fs.existsSync(file) ? `data:image/png;base64,${fs.readFileSync(file).toString('base64')}` : '';
  return `<figure>
    <figcaption>${escapeHtml(caption)}</figcaption>
    ${src ? `<img alt="${escapeHtml(caption)}" src="${src}" />` : '<p>Image missing.</p>'}
  </figure>`;
}

function pillClass(verdict: string): string {
  if (verdict === 'likely-regression') return 'fail';
  if (verdict === 'likely-noise') return 'warn';
  if (verdict === 'no-diff') return 'pass';
  return 'warn';
}
