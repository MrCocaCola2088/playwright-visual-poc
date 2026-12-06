/**
 * @site Navigation Context
 * Machine-readable form: navigation/contexts/todomvc.ts
 * -----------------------------------------------
 * Application: TodoMVC demo (React) – public Playwright practice site
 * Entry URLs:  https://demo.playwright.dev/todomvc/#/          (All)
 *              https://demo.playwright.dev/todomvc/#/active    (Active filter)
 *              https://demo.playwright.dev/todomvc/#/completed (Completed filter)
 * Nav path:    #/ → type in "What needs to be done?" + Enter → item appears in ul.todo-list
 *              → toggle checkbox → footer shows "Clear completed" → filter links switch hash route
 *
 * Key HTML elements & preferred selectors (captured with Playwright MCP, 2026-12-06):
 *   - section.todoapp                              App root (visual contract boundary)
 *   - h1 "todos"                → getByRole('heading', { name: 'todos', level: 1 })
 *   - input.new-todo            → getByPlaceholder('What needs to be done?')
 *   - input#toggle-all          → getByLabel('Mark all as complete')   (only when list is not empty)
 *   - ul.todo-list                                 List container
 *   - li[data-testid="todo-item"]                  One row; gets class "completed" when checked
 *   - label[data-testid="todo-title"]              Row text
 *   - input.toggle[aria-label="Toggle Todo"]       Row checkbox
 *   - button.destroy[aria-label="Delete"]          Row delete (visible on hover)
 *   - input.edit[aria-label="Edit"]                Inline editor (double-click a row)
 *   - span[data-testid="todo-count"]               "<n> item(s) left"
 *   - ul.filters a[href="#/"|"#/active"|"#/completed"]  Filter links; active one has class "selected"
 *   - button.clear-completed "Clear completed"     Only when ≥1 item is completed
 *   - div (yellow banner) "This is just a demo of TodoMVC for testing…"  Static demo notice
 *   - footer.info (contentinfo)                    Credits + "Double-click to edit a todo"
 *
 * Dynamic / variable regions (mask or stabilise before pixel comparison):
 *   - Text caret in input.new-todo (autofocused)   → caret: 'hide' in config
 *   - Row hover state (destroy button appears)     → move mouse away / no hover
 *   - Any user-generated / time-based todo text    → mask the row label
 *   - localStorage key "react-todos" persists state → fresh context per test
 *
 * Agent / MCP notes:
 *   Prefer data-testid and role/label locators above. Scope pixel assertions to
 *   section.todoapp or footer.footer; use toMatchAriaSnapshot for structure.
 * -----------------------------------------------
 */
import path from 'path';
import { test, expect, data } from '../fixtures/todo-fixtures';

test.describe('Masked dynamic regions', () => {
  test('time-stamped todo is masked, rest of the app is compared', async ({ todoPage }) => {
    // A row whose text changes on every run (timestamp) would break a naive baseline.
    const stamp = `Run at ${new Date().toISOString()}`;
    await todoPage.add(data.seed[0], stamp);
    const dynamicRow = todoPage.titles.filter({ hasText: 'Run at ' });
    await expect(dynamicRow).toHaveCount(1);

    await expect(todoPage.app).toHaveScreenshot('masked-dynamic-row.png', {
      mask: [dynamicRow],
      maskColor: '#FF00FF',
    });
  });

  test('stylesheet hides out-of-contract regions before capture', async ({ page, todoPage }) => {
    await todoPage.add(...data.seed);
    // Alternative to mask: inject CSS (fixtures/screenshot.css) that hides the credits footer.
    await expect(page).toHaveScreenshot('full-page-no-credits.png', {
      fullPage: true,
      stylePath: path.join(__dirname, '../fixtures/screenshot.css'),
    });
  });
});
