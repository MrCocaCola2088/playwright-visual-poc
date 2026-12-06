export type HeadingSample = { level: number; text: string };

/**
 * Exactly one h1, and no level may jump by more than one (h2 then h4).
 * Returns human-readable issues. An empty list means the outline is sane.
 */
export function headingIssues(headings: readonly HeadingSample[]): string[] {
  const issues: string[] = [];
  const h1s = headings.filter((heading) => heading.level === 1);
  if (h1s.length !== 1) {
    issues.push(
      h1s.length === 0
        ? 'The page has no h1. A single h1 should state what the page is.'
        : `The page has ${h1s.length} h1 elements. Use exactly one, and use h2 for the next level.`,
    );
  }
  let previous = 0;
  for (const heading of headings) {
    if (previous > 0 && heading.level > previous + 1) {
      const label = heading.text ? ` (“${heading.text}”)` : '';
      issues.push(`Heading level jumps from h${previous} to h${heading.level}${label}.`);
    }
    previous = heading.level;
  }
  return issues;
}
