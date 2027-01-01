---
name: verify-steadylearn
description: How to run the steadylearn web app and prove a change works in a real browser - one command that checks every feature and opens every page in light and dark at desktop and phone width, plus a few-line way to write your own check. Needs no .env, API or account. Use whenever you change or review anything in `app/`, before saying it works, when you need screenshots of the app for a PR, or to reproduce a bug in the app.
---

# Verify the web app

The scripts build `app/`, serve it on a free port and drive it in Chromium.
Stand-ins answer for the API, Cognito, Statsig and Creem, so it never touches
a real service, and values in `app/.env.local` are ignored.

## Set up, once per checkout

Needs Node 24 (`.nvmrc`). From the repo's root:

```bash
npm ci --prefix app
npm install --no-package-lock --prefix .agents/skills/verify-steadylearn/scripts
npx --prefix .agents/skills/verify-steadylearn/scripts playwright-core install chromium   # --with-deps on a Linux server
```

If something is missing, the script says which of these to run.

## Run it

```bash
V=.agents/skills/verify-steadylearn/scripts/verify.mjs
node $V                       # everything, about half a minute
node $V course lesson         # only checks and pages with these words in their name
node $V --tour --out DIR      # only the pages, with screenshots in DIR
node $V --checks              # only the features
node $V --list
```

It exits with 1 when something failed. A check fails when a step doesn't
happen, and also on an error in the page, a call no stand-in answers, or text
that sticks out of the window.

- **While you work:** the checks for what you touched.
- **Before you say it's done:** everything.
- **Look at the screenshots.** The tour can't tell that a page looks wrong.
  They show the visible screen at normal resolution, as PRs here want them.

Several can run at once, in different worktrees too. Each has its own port and
build, and stops what it started.

## Write a check of your own

For a bug to reproduce, or a state the checks don't cover. Keep the file out of
git, unless it should stay (below):

```js
import { start } from '<repo>/.agents/skills/verify-steadylearn/scripts/app.mjs'

const app = await start()
try {
  const { page, state } = await app.open('/courses/estimation', { member: true, enrolled: { estimation: 2 }, width: 390 })
  await page.getByRole('main').getByRole('link', { name: 'Continue' }).first().click()
  await page.screenshot({ path: 'after.png' })
  console.log(page.url(), state.calls, state.problems)
} finally {
  await app.stop()
}
```

`page` is a Playwright page. `open()`'s options are described above it in
`app.mjs`: who is signed in, what they take and pay for, which flags are on,
which calls fail, theme and size.

Drive the app as a person would, by role and label. Check what they would see,
and what reached the stand-in (`state`), not only that nothing broke.

## Keep it true

- **A new or changed feature** gets its check in `checks.mjs`, in the same PR.
  A new page also goes in `PAGES`. Break the feature once to see its check fail.
- **A new API endpoint or field** goes in `stand-in.mjs`, matching what the API
  sends (`api/src/schemas/`).
- **A check fails after your change:** find out whether the app or the check is
  wrong. Never loosen a check to make it pass.

## What it can't tell you

- Whether the real API, Cognito, Creem or Statsig behave as the stand-ins do.
- How it works in Safari, Firefox or on a real phone.
- Anything about the Go API itself: that is `make test` in `api/`.

Say so when it matters for your change.
