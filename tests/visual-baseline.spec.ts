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
import { test, expect, data } from '../fixtures/todo-fixtures';

test.describe('Visual baseline – TodoMVC', () => {
  test('empty state (full page)', async ({ page, todoPage }) => {
    await expect(todoPage.items).toHaveCount(0);
    await expect(page).toHaveScreenshot('empty-state.png', { fullPage: true });
  });

  test('seeded list with one completed item (app region)', async ({ seededTodoPage }) => {
    await expect(seededTodoPage.count).toHaveText(`${data.seed.length - 1} items left`);
    await expect(seededTodoPage.clearCompleted).toBeVisible();
    await expect(seededTodoPage.app).toHaveScreenshot('seeded-list.png');
  });

  test('completed filter view', async ({ page, seededTodoPage }) => {
    await seededTodoPage.filter('Completed');
    await expect(page).toHaveURL(/#\/completed$/);
    await expect(seededTodoPage.items).toHaveCount(1);
    await expect(seededTodoPage.app).toHaveScreenshot('completed-filter.png');
  });

  test('footer component with tighter threshold', async ({ seededTodoPage }) => {
    // Component-level contract: allow almost no pixel drift on the footer.
    await expect(seededTodoPage.footer).toHaveScreenshot('footer.png', { maxDiffPixelRatio: 0.001 });
  });
});
