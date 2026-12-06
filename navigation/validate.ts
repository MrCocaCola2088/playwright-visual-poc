import type { LocatorSpec, NavigationContext } from './types';

const REQUIRED_FIELD: Record<LocatorSpec['by'], keyof LocatorSpec> = {
  role: 'role',
  label: 'text',
  placeholder: 'text',
  text: 'text',
  testid: 'testId',
  css: 'selector',
};

function validateLocator(locator: LocatorSpec, label: string, problems: string[]): void {
  const field = REQUIRED_FIELD[locator.by];
  if (!field) {
    problems.push(`${label}: unknown locator by "${locator.by}"`);
    return;
  }
  const value = locator[field];
  if (typeof value !== 'string' || !value.trim()) {
    problems.push(`${label}: locator by "${locator.by}" needs ${field}`);
  }
  if (locator.within) validateLocator(locator.within, `${label} (within)`, problems);
}

/** Throw when a context is missing the fields an agent needs to triage a diff. */
export function validateNavigationContext(context: NavigationContext): void {
  const problems: string[] = [];
  if (!context.id.trim()) problems.push('id is empty');
  if (!context.application.trim()) problems.push('application is empty');
  if (!/^https?:\/\//.test(context.url)) problems.push('url must be absolute http(s)');
  if (!context.navPath.trim()) problems.push('navPath is empty');
  if (!context.keyRegions.length) problems.push('needs at least one key region');
  if (!context.landmarks.length && !context.ariaSnapshots.length) {
    problems.push('needs a landmark list or an ARIA snapshot');
  }

  const ids = new Set<string>();
  for (const region of [...context.keyRegions, ...context.dynamicRegions]) {
    if (!region.id.trim()) problems.push('region id is empty');
    if (ids.has(region.id)) problems.push(`duplicate region id ${region.id}`);
    ids.add(region.id);
    if (!region.description.trim()) problems.push(`${region.id || '(region)'} is missing a description`);
    validateLocator(region.locator, region.id || '(region)', problems);
  }
  for (const region of context.dynamicRegions) {
    if (!region.reason?.trim()) problems.push(`dynamic region ${region.id} is missing a reason`);
  }
  for (const aria of context.ariaSnapshots) {
    if (!aria.description.trim()) problems.push('ARIA snapshot is missing a description');
    if (!aria.snapshot.trim()) problems.push(`ARIA snapshot "${aria.description}" is empty`);
    validateLocator(aria.target, `ARIA ${aria.description}`, problems);
  }
  for (const landmark of context.landmarks) {
    if (!landmark.role) problems.push('landmark is missing a role');
    if (!landmark.description.trim()) problems.push(`landmark ${landmark.role} is missing a description`);
    if (landmark.within) validateLocator(landmark.within, `landmark ${landmark.role}`, problems);
  }

  if (problems.length) {
    throw new Error(`Navigation context "${context.id}" is invalid:\n- ${problems.join('\n- ')}`);
  }
}
