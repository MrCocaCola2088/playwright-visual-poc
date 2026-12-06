import fs from 'fs';
import path from 'path';
import type { Page } from '@playwright/test';
import { renderReportHtml } from './html';
import type { AuditReport } from './model';

export async function writeSanityPdf(
  page: Page,
  report: AuditReport,
  pdfPath: string,
  outputDir = path.dirname(pdfPath),
  extraHtml = '',
): Promise<void> {
  const html = renderReportHtml(report, extraHtml);
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(path.dirname(pdfPath), { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'report.html'), html);
  fs.writeFileSync(path.join(outputDir, 'report.json'), JSON.stringify(toJson(report), null, 2));

  const reportPage = await page.context().newPage();
  try {
    await reportPage.setContent(html, { waitUntil: 'load', timeout: 60_000 });
    await reportPage.emulateMedia({ media: 'print' });
    await reportPage.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: footer(report.displayHost),
      margin: { top: '14mm', bottom: '16mm', left: '0', right: '0' },
    });
  } finally {
    await reportPage.close();
  }
}

function footer(host: string): string {
  const safe = host.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);
  return `<div style="font-size:9px;width:100%;padding:0 14mm;color:#5c6b7a;font-family:Helvetica,Arial,sans-serif;display:flex;justify-content:space-between;">
    <span>Sanity check · ${safe}</span>
    <span><span class="pageNumber"></span> / <span class="totalPages"></span></span>
  </div>`;
}

function toJson(report: AuditReport): unknown {
  return {
    ...report,
    screenshots: report.screenshots.map((shot) => ({
      label: shot.label,
      file: path.basename(shot.file),
      note: shot.note ?? '',
    })),
  };
}
