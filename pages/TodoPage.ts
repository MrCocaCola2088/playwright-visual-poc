import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Page Object for https://demo.playwright.dev/todomvc/
 * Selectors come from a Playwright MCP exploration of the live demo
 * (see the @site Navigation Context block at the top of every spec).
 */
export class TodoPage {
  readonly page: Page;
  readonly app: Locator;
  readonly demoBanner: Locator;
  readonly heading: Locator;
  readonly newTodo: Locator;
  readonly toggleAll: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly titles: Locator;
  readonly footer: Locator;
  readonly count: Locator;
  readonly filters: Locator;
  readonly clearCompleted: Locator;

  constructor(page: Page) {
    this.page = page;
    this.app = page.locator('section.todoapp');
    this.demoBanner = page.getByText('This is just a demo of TodoMVC for testing');
    this.heading = page.getByRole('heading', { name: 'todos', level: 1 });
    this.newTodo = page.getByPlaceholder('What needs to be done?');
    this.toggleAll = page.getByLabel('Mark all as complete');
    this.list = page.locator('ul.todo-list');
    this.items = page.getByTestId('todo-item');
    this.titles = page.getByTestId('todo-title');
    this.footer = page.locator('footer.footer');
    this.count = page.getByTestId('todo-count');
    this.filters = page.locator('ul.filters');
    this.clearCompleted = page.getByRole('button', { name: 'Clear completed' });
  }

  async goto(hash: '' | '#/active' | '#/completed' = '') {
    await this.page.goto(hash ? `./${hash}` : './');
    await expect(this.heading).toBeVisible();
  }

  async add(...titles: string[]) {
    for (const t of titles) {
      await this.newTodo.fill(t);
      await this.newTodo.press('Enter');
    }
    await expect(this.items).toHaveCount(titles.length);
  }

  async complete(index: number) {
    await this.items.nth(index).getByRole('checkbox', { name: 'Toggle Todo' }).check();
  }

  async filter(name: 'All' | 'Active' | 'Completed') {
    await this.filters.getByRole('link', { name }).click();
  }
}
