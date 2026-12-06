import fs from 'fs';
import path from 'path';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';

const ATTACHMENTS = new Set(['navigation-triage.md', 'navigation-triage.json', 'navigation-triage.sample.md', 'navigation-triage.sample.json']);

/**
 * Copies Navigation Context triage attachments into
 * test-results/navigation-triage/ and writes a single summary.md.
 * The HTML report already shows the per-test attachments; the summary is
 * the file a person or an agent can open without clicking through the UI.
 */
class NavigationTriageReporter implements Reporter {
  private sections: string[] = [];

  onTestEnd(test: TestCase, result: TestResult): void {
    const dir = outputDir();
    const slug = slugify(test.titlePath().join('-'));
    for (const attachment of result.attachments) {
      if (!ATTACHMENTS.has(attachment.name)) continue;
      const body = attachment.body ?? (attachment.path && fs.existsSync(attachment.path) ? fs.readFileSync(attachment.path) : undefined);
      if (!body) continue;
      fs.mkdirSync(dir, { recursive: true });
      const ext = attachment.name.endsWith('.json') ? 'json' : 'md';
      const kind = attachment.name.includes('.sample.') ? 'sample' : 'triage';
      fs.writeFileSync(path.join(dir, `${slug}-retry${result.retry}-${kind}.${ext}`), body);
      if (ext === 'md') {
        const title = test.titlePath().filter(Boolean).join(' › ');
        this.sections.push(`## ${title}\n\n${body.toString('utf8')}`);
      }
    }
  }

  onEnd(): void {
    if (!this.sections.length) return;
    const dir = outputDir();
    fs.mkdirSync(dir, { recursive: true });
    const body = [
      '# Navigation Context diff triage',
      '',
      'Changed pixels classified against each page\'s key regions and dynamic regions.',
      'Likely regression = key region. Likely noise = dynamic region. Needs review = undeclared.',
      '',
      this.sections.join('\n\n'),
      '',
    ].join('\n');
    fs.writeFileSync(path.join(dir, 'summary.md'), body);
  }
}

function outputDir(): string {
  return path.join(process.cwd(), 'test-results', 'navigation-triage');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export default NavigationTriageReporter;
