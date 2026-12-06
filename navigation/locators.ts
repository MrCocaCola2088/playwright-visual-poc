import type { Locator, Page } from '@playwright/test';
import type { LocatorSpec } from './types';

type Scope = Page | Locator;

/**
 * Turn a declarative locator into a Playwright locator.
 * Role, label, and placeholder are preferred over CSS for key regions.
 */
export function resolveLocator(page: Page, spec: LocatorSpec): Locator {
  return resolveWithin(page, spec);
}

function resolveWithin(scope: Scope, spec: LocatorSpec): Locator {
  const root: Scope = spec.within ? resolveWithin(scope, spec.within) : scope;
  let locator: Locator;
  switch (spec.by) {
    case 'role': {
      if (!spec.role) throw new Error('role locator is missing role');
      const options: { name?: string; exact?: boolean; level?: number } = {};
      if (spec.name !== undefined) options.name = spec.name;
      if (spec.exact !== undefined) options.exact = spec.exact;
      if (spec.level !== undefined) options.level = spec.level;
      locator = root.getByRole(spec.role, options);
      break;
    }
    case 'label': {
      if (!spec.text) throw new Error('label locator is missing text');
      locator = root.getByLabel(spec.text, { exact: spec.exact });
      break;
    }
    case 'placeholder': {
      if (!spec.text) throw new Error('placeholder locator is missing text');
      locator = root.getByPlaceholder(spec.text, { exact: spec.exact });
      break;
    }
    case 'text': {
      if (!spec.text) throw new Error('text locator is missing text');
      locator = root.getByText(spec.text, { exact: spec.exact });
      break;
    }
    case 'testid': {
      if (!spec.testId) throw new Error('testid locator is missing testId');
      locator = root.getByTestId(spec.testId);
      break;
    }
    case 'css': {
      if (!spec.selector) throw new Error('css locator is missing selector');
      locator = root.locator(spec.selector);
      break;
    }
    default:
      throw new Error(`Unknown locator by "${(spec as LocatorSpec).by}"`);
  }
  if (spec.nth !== undefined) locator = locator.nth(spec.nth);
  return locator;
}
