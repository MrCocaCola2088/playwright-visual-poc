import type { NavigationContext } from '../types';
import { validateNavigationContext } from '../validate';

/**
 * Typed form of the @site Navigation Context comment at the top of tests/*.spec.ts.
 * The comments stay the exploration notes. This module is what an agent loads.
 * The TodoMVC specs still drive their own screenshots; they are not rewritten.
 */
export const todomvc: NavigationContext = {
  id: 'todomvc',
  application: 'TodoMVC demo (React)',
  url: 'https://demo.playwright.dev/todomvc/#/',
  navPath:
    'Open #/ → type in "What needs to be done?" and press Enter → toggle a checkbox → the footer shows Clear completed → filter links switch the hash route (#/active, #/completed).',
  keyRegions: [
    {
      id: 'app',
      description: 'App root, the visual contract boundary',
      locator: { by: 'css', selector: 'section.todoapp' },
    },
    {
      id: 'heading',
      description: 'Page heading',
      locator: { by: 'role', role: 'heading', name: 'todos', level: 1 },
    },
    {
      id: 'new-todo',
      description: 'New todo textbox',
      locator: { by: 'placeholder', text: 'What needs to be done?' },
    },
    {
      id: 'list',
      description: 'Todo list',
      locator: { by: 'css', selector: 'ul.todo-list' },
    },
    {
      id: 'footer',
      description: 'Count, filters, and clear-completed',
      locator: { by: 'css', selector: 'footer.footer' },
    },
    {
      id: 'count',
      description: 'Remaining-items count',
      locator: { by: 'testid', testId: 'todo-count' },
    },
  ],
  dynamicRegions: [
    {
      id: 'input-caret',
      description: 'Text caret in the autofocused new-todo field',
      locator: { by: 'placeholder', text: 'What needs to be done?' },
      reason: 'The caret blinks. Config sets caret: hide, so this region is not masked.',
      mask: false,
    },
    {
      id: 'row-hover',
      description: 'Per-row delete control that appears on hover',
      locator: { by: 'role', role: 'button', name: 'Delete' },
      reason: 'The destroy button is only painted while the row is hovered. Tests leave the pointer outside the list.',
      mask: false,
    },
    {
      id: 'timestamped-todo',
      description: 'A todo whose text embeds the current time',
      locator: { by: 'text', text: 'Run at' },
      reason: 'The label changes on every run. Mask the row so the rest of the app can still be compared.',
      mask: true,
    },
  ],
  ariaSnapshots: [
    {
      description: 'Header and new-todo textbox',
      target: { by: 'css', selector: 'header.header' },
      snapshot: `
        - heading "todos" [level=1]
        - textbox "What needs to be done?"
      `,
    },
    {
      description: 'Footer count, filters, and clear-completed',
      target: { by: 'css', selector: 'footer.footer' },
      snapshot: `
        - strong: "2"
        - text: items left
        - list:
          - listitem:
            - link "All"
          - listitem:
            - link "Active"
          - listitem:
            - link "Completed"
        - button "Clear completed"
      `,
    },
  ],
  landmarks: [],
  notes:
    'Todos persist in localStorage under "react-todos". Each test gets a fresh browser context, so baselines never share state. Prefer data-testid and role locators. Scope pixel assertions to section.todoapp or footer.footer.',
};

validateNavigationContext(todomvc);
