# Using this repo with a Playwright MCP agent

Every spec in `tests/` starts with an `@site Navigation Context` block. It was written from a real
Playwright MCP exploration of https://demo.playwright.dev/todomvc/ (navigate → snapshot → type →
click → evaluate DOM) and is the contract an agent reads **before** it touches the browser.

## What the block gives an agent

| Field | How the agent uses it |
|-------|-----------------------|
| Entry URLs | First `browser_navigate` target; hash routes for each filter view |
| Nav path | The ordered actions that reach each state under visual contract |
| Selector / data-testid map | Locators to use instead of guessing from a fresh snapshot |
| Dynamic regions | What to `mask`, hide via `stylePath`, or stabilise before a screenshot |
| Agent notes | Scope for pixel assertions (`section.todoapp`, `footer.footer`) vs ARIA assertions |

## Typical agent loop

1. Read the spec header (no browser needed yet).
2. `browser_navigate` to the entry URL and `browser_snapshot` to confirm the ARIA tree still matches
   the documented elements. If it does not, the context block is stale – update it first.
3. Reproduce the nav path with `browser_type` / `browser_click` using the documented locators.
4. Write or extend a spec: `toHaveScreenshot` for pixels (with masks from the dynamic-regions list)
   and `toMatchAriaSnapshot` for meaning.
5. Run `npx playwright test`; on a diff, open `test-results/**/<name>-diff.png` and decide:
   real regression → fix the app; intended change → `npx playwright test --update-snapshots` in CI.

## Example MCP config (Claude Desktop / Cursor / any MCP client)

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

## Prompt template for an agent

> Read the `@site Navigation Context` block in `tests/visual-baseline.spec.ts`. Using the Playwright
> MCP tools, verify the documented selectors still exist on the entry URL. Then add a visual test for
> the `#/active` filter view that masks every dynamic region listed in the block, plus an ARIA
> snapshot of the footer. Do not invent selectors that are not in the block or the live snapshot.
