import { area, containsPoint } from './boxes';
import type { RgbaImage } from './image';
import type { RegionBox, TriageKind, TriageReport, TriageVerdict } from './types';

/**
 * Channel delta above which a pixel counts as changed.
 * Playwright still decides pass/fail (threshold 0.2 in YIQ, plus the diff budget).
 * This tolerance only localizes a diff that already failed, so anti-aliasing
 * speckle is not reported as a region hit.
 */
export const CHANGED_PIXEL_TOLERANCE = 24;

export const TRIAGE_RULE =
  'The smallest region that contains a changed pixel wins. On a tie, a masked dynamic region wins over a key region; an unmasked backdrop does not. A pixel in no region is undeclared.';

export type TriageInput = {
  expected: RgbaImage;
  actual: RgbaImage;
  regions: RegionBox[];
  pageId: string;
  pageUrl: string;
  screenshot: string;
  kind?: TriageKind;
  tolerance?: number;
};

type Winner = {
  id: string;
  kind: 'key' | 'dynamic' | 'undeclared';
};

/**
 * Compare two RGBA images and classify every changed pixel against the
 * navigation-context boxes.
 *
 * Coordinates are screenshot pixels, origin at the top-left of the image.
 * Region boxes may extend outside the image (a full-bleed video behind a
 * short header). Area is the full box, so the backdrop stays larger than
 * the key region sitting on top of it.
 */
export function triageImage(input: TriageInput): TriageReport {
  const tolerance = input.tolerance ?? CHANGED_PIXEL_TOLERANCE;
  const width = Math.max(input.expected.width, input.actual.width);
  const height = Math.max(input.expected.height, input.actual.height);
  const sizeMismatch =
    input.expected.width !== input.actual.width || input.expected.height !== input.actual.height
      ? {
          expected: { width: input.expected.width, height: input.expected.height },
          actual: { width: input.actual.width, height: input.actual.height },
        }
      : undefined;

  const pixelCount = new Map<string, number>();
  for (const region of input.regions) pixelCount.set(region.id, 0);
  let undeclared = 0;
  let changedPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!pixelChanged(input.expected, input.actual, x, y, tolerance)) continue;
      changedPixels++;
      const winner = winningRegion(input.regions, x, y);
      if (winner.kind === 'undeclared') undeclared++;
      else pixelCount.set(winner.id, (pixelCount.get(winner.id) ?? 0) + 1);
    }
  }

  const regions = input.regions.map((region) => ({
    id: region.id,
    kind: region.kind,
    description: region.description,
    reason: region.reason,
    mask: region.mask,
    pixels: pixelCount.get(region.id) ?? 0,
    box: region.box,
  }));

  const keyRegions = regions.filter((region) => region.kind === 'key' && region.pixels > 0);
  const dynamicRegions = regions.filter((region) => region.kind === 'dynamic' && region.pixels > 0);
  const keyPixels = keyRegions.reduce((sum, region) => sum + region.pixels, 0);
  const dynamicPixels = dynamicRegions.reduce((sum, region) => sum + region.pixels, 0);

  const buckets = {
    key: {
      pixels: keyPixels,
      regions: keyRegions
        .map(({ id, description, reason, pixels }) => ({ id, description, reason, pixels }))
        .sort((a, b) => b.pixels - a.pixels || a.id.localeCompare(b.id)),
    },
    dynamic: {
      pixels: dynamicPixels,
      regions: dynamicRegions
        .map(({ id, description, reason, pixels }) => ({ id, description, reason, pixels }))
        .sort((a, b) => b.pixels - a.pixels || a.id.localeCompare(b.id)),
    },
    undeclared: { pixels: undeclared },
  };

  const verdict = verdictFor(buckets, changedPixels, !!sizeMismatch);
  const summary = summarize(buckets, changedPixels, sizeMismatch);

  const report: TriageReport = {
    kind: input.kind ?? 'failure',
    verdict,
    summary,
    pageId: input.pageId,
    pageUrl: input.pageUrl,
    screenshot: input.screenshot,
    changedPixels,
    tolerance,
    imageSize: { width, height },
    buckets,
    regions,
    rule: TRIAGE_RULE,
  };
  if (sizeMismatch) report.sizeMismatch = sizeMismatch;
  return report;
}

function pixelChanged(expected: RgbaImage, actual: RgbaImage, x: number, y: number, tolerance: number): boolean {
  const inExpected = x < expected.width && y < expected.height;
  const inActual = x < actual.width && y < actual.height;
  if (!inExpected || !inActual) return true;
  const ei = (y * expected.width + x) * 4;
  const ai = (y * actual.width + x) * 4;
  for (let channel = 0; channel < 4; channel++) {
    if (Math.abs(expected.data[ei + channel] - actual.data[ai + channel]) > tolerance) return true;
  }
  return false;
}

function winningRegion(regions: RegionBox[], x: number, y: number): Winner {
  let best: RegionBox | undefined;
  let bestArea = Infinity;
  for (const region of regions) {
    if (!containsPoint(region.box, x, y)) continue;
    const regionArea = area(region.box);
    if (!best || regionArea < bestArea || (regionArea === bestArea && beatsTie(region, best))) {
      best = region;
      bestArea = regionArea;
    }
  }
  if (!best) return { id: '', kind: 'undeclared' };
  return { id: best.id, kind: best.kind };
}

/** Equal-area tie: an explicit mask is noise; an unmasked backdrop is not. */
function beatsTie(candidate: RegionBox, incumbent: RegionBox): boolean {
  const candidateMask = candidate.kind === 'dynamic' && candidate.mask !== false;
  const incumbentMask = incumbent.kind === 'dynamic' && incumbent.mask !== false;
  if (candidateMask !== incumbentMask) return candidateMask;
  if (candidate.kind !== incumbent.kind) return candidate.kind === 'key';
  return candidate.id < incumbent.id;
}

function verdictFor(
  buckets: TriageReport['buckets'],
  changedPixels: number,
  sizeMismatch: boolean,
): TriageVerdict {
  if (changedPixels === 0 && !sizeMismatch) return 'no-diff';
  if (buckets.key.pixels > 0) return 'likely-regression';
  if (buckets.dynamic.pixels > 0 && buckets.undeclared.pixels === 0 && !sizeMismatch) return 'likely-noise';
  return 'needs-review';
}

function summarize(
  buckets: TriageReport['buckets'],
  changedPixels: number,
  sizeMismatch: TriageReport['sizeMismatch'],
): string {
  const sentences: string[] = [];
  if (sizeMismatch) {
    sentences.push(
      `Image size changed from ${sizeMismatch.expected.width}×${sizeMismatch.expected.height} to ${sizeMismatch.actual.width}×${sizeMismatch.actual.height}.`,
    );
  }
  if (changedPixels === 0) {
    sentences.push('No pixel differs by more than the channel tolerance.');
    return sentences.join(' ');
  }
  if (buckets.key.pixels > 0) {
    sentences.push(
      `${countNoun(buckets.key.pixels)} ${verb(buckets.key.pixels, 'overlaps', 'overlap')} key region ${idList(buckets.key.regions)}. Treat that as a real regression.`,
    );
  }
  if (buckets.dynamic.pixels > 0) {
    sentences.push(
      `${countNoun(buckets.dynamic.pixels)} ${verb(buckets.dynamic.pixels, 'overlaps', 'overlap')} dynamic region ${idList(buckets.dynamic.regions)}. That is likely noise.`,
    );
  }
  if (buckets.undeclared.pixels > 0) {
    sentences.push(
      `${countNoun(buckets.undeclared.pixels)} ${verb(buckets.undeclared.pixels, 'sits', 'sit')} outside every declared region and ${verb(buckets.undeclared.pixels, 'needs', 'need')} a look.`,
    );
  }
  return sentences.join(' ');
}

function countNoun(count: number): string {
  return `${count} changed pixel${count === 1 ? '' : 's'}`;
}

function verb(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

function idList(regions: { id: string }[]): string {
  return regions.map((region) => `\`${region.id}\``).join(', ');
}

const VERDICT_TITLE: Record<TriageVerdict, string> = {
  'likely-regression': 'likely regression',
  'likely-noise': 'likely noise',
  'needs-review': 'needs review',
  'no-diff': 'no diff',
};

export function formatTriageMarkdown(report: TriageReport): string {
  const lines: string[] = [];
  lines.push(`# Diff triage: ${VERDICT_TITLE[report.verdict]}`);
  lines.push('');
  if (report.kind === 'sample') {
    lines.push('Kind: sample. These pixels were drawn to show the three buckets; this is not a live failure.');
  } else {
    lines.push('Kind: failure. A visual assertion failed; this report classifies the changed pixels.');
  }
  lines.push('');
  lines.push(`**Verdict: ${report.verdict}.** ${report.summary}`);
  lines.push('');
  lines.push(`- Page: ${report.pageId} (${report.pageUrl})`);
  lines.push(`- Screenshot: \`${report.screenshot}\``);
  lines.push(`- Changed pixels: ${report.changedPixels} (channel tolerance ${report.tolerance})`);
  if (report.sizeMismatch) {
    lines.push(
      `- Size: expected ${report.sizeMismatch.expected.width}×${report.sizeMismatch.expected.height}, actual ${report.sizeMismatch.actual.width}×${report.sizeMismatch.actual.height}`,
    );
  } else {
    lines.push(`- Image: ${report.imageSize.width}×${report.imageSize.height}`);
  }
  lines.push('');
  lines.push('| Bucket | Pixels | Read as |');
  lines.push('| --- | ---: | --- |');
  lines.push(`| Key region | ${report.buckets.key.pixels} | Likely a real regression |`);
  lines.push(`| Dynamic region | ${report.buckets.dynamic.pixels} | Likely noise |`);
  lines.push(`| Undeclared | ${report.buckets.undeclared.pixels} | Needs review |`);
  lines.push('');
  lines.push('## Regions with changed pixels');
  lines.push('');
  const hits = report.regions.filter((region) => region.pixels > 0);
  if (!hits.length) {
    lines.push('None.');
  } else {
    for (const region of hits) {
      const reason = region.reason ? ` — ${region.reason}` : '';
      lines.push(
        `- ${region.kind} \`${region.id}\` — ${region.pixels} px — ${region.description}${reason} — box ${region.box.x},${region.box.y} ${region.box.width}×${region.box.height}`,
      );
    }
  }
  lines.push('');
  lines.push(`Overlap rule: ${report.rule}`);
  lines.push('');
  return lines.join('\n');
}

export function formatTriageJson(report: TriageReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}
