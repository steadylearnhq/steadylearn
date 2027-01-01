#!/usr/bin/env node
// Usage: verify.mjs [--list] [--tour | --checks] [--out DIR] [words to pick checks and pages by]
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { start } from './app.mjs'
import { CHECKS, PAGES } from './checks.mjs'

const { values: flags, positionals: words } = parseArgs({
  allowPositionals: true,
  options: { list: { type: 'boolean' }, tour: { type: 'boolean' }, checks: { type: 'boolean' }, out: { type: 'string' } },
})
const picked = (names) => Object.keys(names).filter((name) => !words.length || words.some((w) => name.includes(w)))
const checks = flags.tour ? [] : picked(CHECKS)
const pages = flags.checks ? [] : picked(PAGES)
if (flags.list) {
  console.log(['Checks:', ...checks, '', 'Pages in the tour:', ...pages].join('\n'))
  process.exit()
}
if (!checks.length && !pages.length) {
  console.error(`Nothing matches "${words.join(' ')}". See --list.`)
  process.exit(2)
}

const out = flags.out ? resolve(flags.out) : mkdtempSync(join(tmpdir(), 'verify-shots-'))
mkdirSync(out, { recursive: true })
const app = await start().catch((error) => {
  console.error(error.message)
  process.exit(2)
})

/** Elements with text that stick out of the window. The page clips them, so it never scrolls sideways itself. */
const stickingOut = () =>
  [...document.querySelectorAll('.shell *, main *')]
    .filter((el) => {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false
      const box = el.getBoundingClientRect()
      if (box.width < 2 || (box.right <= innerWidth + 1 && box.left >= -1)) return false
      for (let p = el.parentElement; p && !p.matches('.shell, body'); p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false
      return getComputedStyle(el).visibility === 'visible'
    })
    .map((el) => `sticks out sideways: "${el.textContent.trim().slice(0, 40)}"`)

const jobs = checks.map((name) => ({ name, run: CHECKS[name] }))
for (const name of pages)
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 390])
      jobs.push({
        name: `tour: ${name}-${theme}-${width}`,
        async run(open) {
          const [path, options] = PAGES[name]
          const { page, state } = await open(path, { ...options, theme, width, height: width === 390 ? 844 : 900 })
          await page.waitForLoadState('networkidle')
          await page.evaluate(() => document.fonts.ready)
          await page.screenshot({ path: join(out, `${name}-${theme}-${width}.png`) })
          state.problems.push(...(await page.evaluate(stickingOut)))
        },
      })

let failed = 0
const total = jobs.length
async function worker() {
  for (let job; (job = jobs.shift()); ) {
    const opened = []
    const open = async (...args) => {
      const one = await app.open(...args)
      opened.push(one)
      return { ...one, base: app.base }
    }
    const problems = []
    try {
      await job.run(open)
    } catch (error) {
      problems.push(error.message.split('\n').slice(0, 3).join(' '))
      const shot = join(out, `FAILED-${job.name.replace(/\W+/g, '-')}.png`)
      if (await opened.at(-1)?.page.screenshot({ path: shot }).catch(() => undefined)) problems.push(`at ${opened.at(-1).page.url()}, see ${shot}`)
    }
    problems.push(...opened.flatMap((o) => o.state.problems))
    await Promise.all(opened.map((o) => o.context.close()))
    if (problems.length) failed++
    if (problems.length || !job.name.startsWith('tour')) console.log([`${problems.length ? 'FAIL' : 'pass'}  ${job.name}`, ...new Set(problems)].join('\n        '))
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
await app.stop()
console.log(`\n${total - failed} of ${total} passed. Screenshots: ${out}`)
process.exit(failed ? 1 : 0)
