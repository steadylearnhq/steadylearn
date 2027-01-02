// Builds the app, serves it on a free port and opens pages against stand-in
// services. Import it to write a check of your own; see SKILL.md.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { answer, CLIENT, createState, HOSTS, sessionCookies } from './stand-in.mjs'

const APP = fileURLToPath(new URL('../../../../app', import.meta.url))
const HERE = fileURLToPath(new URL('.', import.meta.url))

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })

/** Builds and serves the app. Answers with open() and stop(). */
export async function start() {
  if (!existsSync(join(APP, 'node_modules'))) throw new Error(`The app's packages are missing. Run: npm ci --prefix ${APP}`)
  const { chromium } = await import('playwright-core').catch(() => {
    throw new Error(`Playwright is missing. Run: npm install --prefix ${HERE}`)
  })
  const browser = await chromium.launch().catch((error) => {
    throw new Error(`No browser to test in. Run: npx --prefix ${HERE} playwright-core install chromium\n(add --with-deps on a Linux server)\n${error.message}`)
  })

  const port = await freePort(), base = `http://localhost:${port}`, dist = mkdtempSync(join(tmpdir(), 'verify-steadylearn-'))
  // Every variable is set, so a real value in app/.env.local is never used.
  const env = {
    ...process.env, VITE_API_URL: HOSTS.api, VITE_USER_POOL_ID: 'us-east-1_verify', VITE_USER_POOL_CLIENT_ID: CLIENT, VITE_USER_POOL_DOMAIN: HOSTS.auth,
    VITE_COGNITO_OAUTH_REDIRECT_SIGN_IN: `${base}/external-auth`, VITE_COGNITO_OAUTH_REDIRECT_SIGN_OUT: `${base}/login`,
    VITE_STATSIG_CLIENT_KEY: 'client-verify', VITE_STATSIG_ENVIRONMENT: 'development',
  }
  const vite = join(APP, 'node_modules/vite/bin/vite.js')
  let server
  const clean = () => {
    server?.kill()
    rmSync(dist, { recursive: true, force: true })
  }
  process.once('exit', clean) // also when interrupted; Playwright closes its browser itself
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(130))
  const stop = () => browser.close().finally(clean)
  try {
    execFileSync(process.execPath, [vite, 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: APP, env, stdio: 'inherit' })
    server = spawn(process.execPath, [vite, 'preview', '--outDir', dist, '--port', port, '--strictPort'], { cwd: APP, env, stdio: 'ignore' })
    for (let i = 0; !(await fetch(base).then((r) => r.ok, () => false)); i++) {
      if (i > 100 || server.exitCode !== null) throw new Error(`The app didn't start on port ${port}`)
      await new Promise((r) => setTimeout(r, 100))
    }
  } catch (error) {
    await stop()
    throw error
  }

  /**
   * Opens `path` in a fresh browser profile. Options: member, enrolled
   * ({ courseId: lessons done }), saved ([courseId], or null for an API that
   * doesn't send the field), subscribed, gates ({ name: true }), fail (calls
   * answered with a 500, such as 'GET /v1/catalog'), theme, width,
   * height, cookies (false shows the cookie sheet), motion.
   * `state.calls` lists the API calls made, `state.problems` what went wrong.
   */
  async function open(path, { member = false, theme = 'light', width = 1440, height = 900, cookies = true, motion = false, ...services } = {}) {
    const state = createState(services)
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion ? 'no-preference' : 'reduce' })
    context.setDefaultTimeout(8000)
    if (member) await context.addCookies(sessionCookies(base))
    await context.addInitScript(([theme, cookies]) => {
      localStorage['sl-theme'] ??= theme
      if (cookies) localStorage['sl-cookies'] ??= 'essential'
    }, [theme, cookies])
    await context.route((url) => url.origin !== base, (route) => answer(state, route))
    const page = await context.newPage()
    page.on('pageerror', (error) => state.problems.push(`page error: ${error.message}`))
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && state.problems.push(`console: ${m.text()}`))
    await page.goto(base + path)
    await page.locator('h1').first().waitFor()
    return { page, context, state }
  }
  return { base, open, stop }
}
