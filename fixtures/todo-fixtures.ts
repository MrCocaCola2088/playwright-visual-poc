import { test as base, expect } from '@playwright/test';
import { TodoPage } from '../pages/TodoPage';
import data from './todos.json';

type Fixtures = {
  todoPage: TodoPage;
  /** TodoPage with the deterministic seed list from fixtures/todos.json */
  seededTodoPage: TodoPage;
};

export const test = base.extend<Fixtures>({
  todoPage: async ({ page }, use) => {
    // The demo persists todos in localStorage ("react-todos").
    // Every test gets a fresh browser context, so state never leaks between baselines.
    const todo = new TodoPage(page);
    await todo.goto();
    await use(todo);
  },
  seededTodoPage: async ({ todoPage }, use) => {
    await todoPage.add(...data.seed);
    await todoPage.complete(data.completeIndex);
    await use(todoPage);
  },
});

export { expect, data };
