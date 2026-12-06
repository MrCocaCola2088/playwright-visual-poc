# Using this repo with a Playwright MCP agent

Every spec in `tests/` starts with an `@site Navigation Context` block. It was written from a real
Playwright MCP exploration of https://demo.playwright.dev/todomvc/ (navigate → snapshot → type →
click → evaluate DOM) and is the contract an agent reads **before** it touches the browser.

The comment is the exploration note. The machine-readable form is a typed module under
`navigation/contexts/` (`todomvc.ts` for the demo app, `spacex-home.ts` for the public homepage).
Load that module. It lists the URL, key regions, dynamic regions with a reason for each, and the
ARIA snapshot or landmark list.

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
5. Run `npx playwright test`. If a context-driven screenshot fails, read
   `test-results/navigation-triage/summary.md` (also attached to the HTML report as
   `navigation-triage.md` / `.json`) before staring at the diff PNG.
   - `likely-regression` — changed pixels overlap a key region. Fix the app, or accept it and update baselines in Linux CI.
   - `likely-noise` — changed pixels sit only in a declared dynamic region (timestamp, video, carousel, banner). Tighten the mask or the stabilize CSS.
   - `needs-review` — changed pixels fall outside every declared region. Add the region to the context, or treat it as a regression.
   A worked example is `docs/navigation-triage.sample.md`.

## Sanity-check any URL

After you have opened a site with the Playwright MCP tools, run the generic sanity suite against that same URL. Do not submit forms, start a trial, or create an account while exploring. The suite is read-only as well: it loads the page, scans it, and requests same-origin links with HTTP GET. It skips sign-up, login, checkout, and password URLs.

1. `browser_navigate` to the URL, then `browser_snapshot` (or the accessibility snapshot) so you know the page actually rendered.
2. Run one of:

```bash
SANITY_URL=https://example.com npx playwright test sanity
npm run sanity -- --url=https://example.com
```

3. Read `sanity-report/sanity-report.pdf`. The same file is attached to the Playwright HTML report. Possible bugs are the failed checks with evidence. Recommendations are ordered with failures first.

The suite is not part of `npm test`. A missing URL stops the run before the browser starts.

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

> Read `navigation/contexts/todomvc.ts` and the `@site Navigation Context` block in
> `tests/visual-baseline.spec.ts`. Using the Playwright MCP tools, verify the documented selectors
> still exist on the entry URL. Then add a visual test for the `#/active` filter view that masks
> every dynamic region listed in the context, plus an ARIA snapshot of the footer. Do not invent
> selectors that are not in the context or the live snapshot.
